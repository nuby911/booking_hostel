import crypto from "node:crypto";
import type { Prisma, PrismaClient, ReservationStatus } from "@prisma/client";
import { env } from "../../config/env";
import type {
  AiGateway,
  GeminiContent,
  GeminiFunctionDeclaration,
  GeminiPart,
} from "../../config/gemini";
import type { AuthUser } from "../../middlewares/auth.middleware";
import {
  diffDays,
  formatUtcDate,
  hasDateOverlap,
  tryParseUtcDate,
} from "../../utils/date";
import { AiEnterpriseService } from "./ai-enterprise.service";
import type { ChatRequestInput } from "./ai.schema";

export interface RecommendedRoomCardDto {
  id: number;
  name: string;
  roomNumber: string;
  capacity: number;
  pricePerNight: number;
  primaryImage: string | null;
  checkIn?: string;
  checkOut?: string;
  facilities: string[];
}

export interface ChatMessageDto {
  id: number;
  sender: "user" | "assistant";
  message: string;
  recommendedRooms: RecommendedRoomCardDto[];
  createdAt: string;
}

export interface AiChatResultDto {
  sessionToken: string;
  reply: string;
  recommendedRooms: RecommendedRoomCardDto[];
  requiresConfirmation?: boolean;
  pendingAction?: string;
}

export interface AiSessionHistoryDto {
  sessionToken: string;
  messages: ChatMessageDto[];
}

const MAX_TOOL_ITERATIONS = 3;
const CONTEXT_MESSAGE_LIMIT = 8;

const AI_TOOLS: GeminiFunctionDeclaration[] = [
  {
    name: "search_available_rooms",
    description:
      "Mencari dan merekomendasikan kamar privat HOSTELIA yang aktif dan tersedia berdasarkan tanggal check-in/check-out, jumlah tamu, anggaran maksimal per malam (Rupiah), dan fasilitas yang diinginkan.",
    parameters: {
      type: "OBJECT",
      properties: {
        checkIn: {
          type: "STRING",
          description: "Tanggal check-in opsional format YYYY-MM-DD",
        },
        checkOut: {
          type: "STRING",
          description: "Tanggal check-out opsional format YYYY-MM-DD",
        },
        guests: {
          type: "INTEGER",
          description: "Jumlah tamu minimal (contoh: 1, 2, 4)",
        },
        maxPrice: {
          type: "NUMBER",
          description:
            "Harga maksimal per malam dalam Rupiah (contoh: 250000 untuk 250 ribu)",
        },
        facilities: {
          type: "ARRAY",
          items: { type: "STRING" },
          description:
            "Daftar nama fasilitas yang diminta (contoh: ['AC', 'Wi-Fi', 'Balkon'])",
        },
      },
    },
  },
  {
    name: "get_hostel_knowledge",
    description:
      "Mengambil informasi resmi profil HOSTELIA (alamat, telepon, email, jam check-in/check-out, kebijakan umum) serta daftar FAQ aktif (parkir, early check-in, Wi-Fi, pembatalan, pembayaran, aturan merokok, syarat KTP).",
    parameters: {
      type: "OBJECT",
      properties: {},
    },
  },
  {
    name: "semantic_faq_search",
    description:
      "Mencari FAQ dan detail kamar yang paling relevan berdasarkan kemiripan semantik pertanyaan tamu.",
    parameters: {
      type: "OBJECT",
      properties: {
        query: {
          type: "STRING",
          description: "Pertanyaan atau kata kunci pencarian tamu",
        },
      },
    },
  },
  {
    name: "get_analytics_summary",
    description:
      "Mengambil metrik ringkasan read-only resmi HOSTELIA (jumlah kamar aktif, pendapatan lunas, status reservasi) untuk admin terautentikasi.",
    parameters: {
      type: "OBJECT",
      properties: {
        question: {
          type: "STRING",
          description: "Pertanyaan analitik admin",
        },
      },
    },
  },
];

function buildSystemInstruction(todayIso: string): string {
  return [
    "Kamu adalah Asisten AI resmi HOSTELIA (hostel khusus kamar privat).",
    `Tanggal hari ini (UTC): ${todayIso}.`,
    "Aturan ketat:",
    "1. Jawab singkat, ramah, jelas, dalam bahasa Indonesia, tanpa markdown berlebihan.",
    "2. JANGAN PERNAH mengarang harga kamar, fasilitas, ketersediaan tanggal, atau kebijakan hostel.",
    "3. Untuk pertanyaan harga, daftar kamar, ketersediaan, atau rekomendasi kamar, WAJIB panggil tool `search_available_rooms`.",
    "4. Untuk pertanyaan kebijakan, alamat, kontak, jam check-in/out, parkir, Wi-Fi, pembatalan, atau aturan hostel, WAJIB panggil tool `get_hostel_knowledge`.",
    "5. Jika tamu mencari kamar tanpa menyebut tanggal, tetap bantu cari berdasarkan harga/kapasitas/fasilitas lalu ingatkan singkat untuk memilih tanggal check-in & check-out agar ketersediaan pasti bisa dicek.",
    "6. Jika hasil pencarian kamar kosong, sampaikan jujur dan sarankan menaikkan budget atau mengubah tanggal.",
    "7. Jika kamar ditemukan, ringkas poin pentingnya karena kartu kamar interaktif sudah otomatis ditampilkan di bawah jawabanmu.",
  ].join("\n");
}

function isBlockingReservation(
  resv: { status: ReservationStatus; expiresAt: Date },
  now: Date
): boolean {
  if (resv.status === "confirmed" || resv.status === "checked_in") {
    return true;
  }
  return (
    resv.status === "pending_payment" &&
    resv.expiresAt.getTime() > now.getTime()
  );
}

function pickPrimaryImage(
  images: Array<{ imageUrl: string; isPrimary: boolean; sortOrder: number }>
): string | null {
  if (!images || images.length === 0) return null;
  const sorted = [...images].sort((a, b) => {
    if (a.isPrimary !== b.isPrimary) return a.isPrimary ? -1 : 1;
    return a.sortOrder - b.sortOrder;
  });
  return sorted[0]?.imageUrl ?? null;
}

function parseStoredRecommendedRooms(raw: unknown): RecommendedRoomCardDto[] {
  if (!Array.isArray(raw)) return [];
  return raw as RecommendedRoomCardDto[];
}

export class AiService {
  constructor(
    private readonly prisma: PrismaClient,
    private readonly ai: AiGateway
  ) {}

  private async runSearchRoomsTool(args: Record<string, unknown>): Promise<{
    toolPayload: Record<string, unknown>;
    cards: RecommendedRoomCardDto[];
  }> {
    const rawCheckIn =
      typeof args.checkIn === "string" ? args.checkIn.trim() : undefined;
    const rawCheckOut =
      typeof args.checkOut === "string" ? args.checkOut.trim() : undefined;

    const checkInDate = rawCheckIn ? tryParseUtcDate(rawCheckIn) : null;
    const checkOutDate = rawCheckOut ? tryParseUtcDate(rawCheckOut) : null;
    const hasValidDates =
      checkInDate !== null &&
      checkOutDate !== null &&
      diffDays(checkInDate, checkOutDate) > 0;

    const guests =
      typeof args.guests === "number" && Number.isFinite(args.guests) && args.guests >= 1
        ? Math.floor(args.guests)
        : undefined;

    const maxPrice =
      typeof args.maxPrice === "number" &&
      Number.isFinite(args.maxPrice) &&
      args.maxPrice > 0
        ? args.maxPrice
        : undefined;

    const requestedFacilities = Array.isArray(args.facilities)
      ? args.facilities
          .filter((item): item is string => typeof item === "string")
          .map((s) => s.trim().toLowerCase())
          .filter(Boolean)
      : [];

    const rooms = await this.prisma.room.findMany({
      where: { status: "active" },
      include: {
        images: true,
        facilities: { include: { facility: true } },
      },
      orderBy: { pricePerNight: "asc" },
    });

    const now = new Date();
    const blockedRoomIds = new Set<number>();

    if (hasValidDates && checkInDate && checkOutDate) {
      const reservations = await this.prisma.reservation.findMany({
        where: {
          status: { in: ["confirmed", "checked_in", "pending_payment"] },
        },
        select: {
          roomId: true,
          checkIn: true,
          checkOut: true,
          status: true,
          expiresAt: true,
        },
      });

      for (const r of reservations) {
        if (
          isBlockingReservation(r, now) &&
          hasDateOverlap(r.checkIn, r.checkOut, checkInDate, checkOutDate)
        ) {
          blockedRoomIds.add(r.roomId);
        }
      }
    }

    const candidates = rooms
      .filter((room) => {
        if (hasValidDates && blockedRoomIds.has(room.id)) return false;
        if (guests !== undefined && room.capacity < guests) return false;
        const price = Number(room.pricePerNight);
        if (maxPrice !== undefined && price > maxPrice) return false;

        if (requestedFacilities.length > 0) {
          const roomFacNames = room.facilities
            .map((rf) => rf.facility?.name.toLowerCase() ?? "")
            .filter(Boolean);
          const allMatched = requestedFacilities.every((reqName) =>
            roomFacNames.some(
              (fn) => fn.includes(reqName) || reqName.includes(fn)
            )
          );
          if (!allMatched) return false;
        }

        return true;
      })
      .map((room) => {
        const facNames = room.facilities
          .map((rf) => rf.facility?.name)
          .filter((n): n is string => Boolean(n));
        return {
          id: room.id,
          name: room.name,
          roomNumber: room.roomNumber,
          capacity: room.capacity,
          pricePerNight: Number(room.pricePerNight),
          primaryImage: pickPrimaryImage(room.images),
          ...(hasValidDates && checkInDate && checkOutDate
            ? {
                checkIn: formatUtcDate(checkInDate),
                checkOut: formatUtcDate(checkOutDate),
              }
            : {}),
          facilities: facNames,
        } satisfies RecommendedRoomCardDto;
      });

    candidates.sort((a, b) => a.pricePerNight - b.pricePerNight);
    const topCards = candidates.slice(0, 4);

    const lowestActivePrice =
      rooms.length > 0
        ? Math.min(...rooms.map((r) => Number(r.pricePerNight)))
        : null;

    return {
      cards: topCards,
      toolPayload: {
        dateChecked: hasValidDates,
        checkIn: hasValidDates && checkInDate ? formatUtcDate(checkInDate) : null,
        checkOut:
          hasValidDates && checkOutDate ? formatUtcDate(checkOutDate) : null,
        totalMatched: candidates.length,
        lowestActiveRoomPrice: lowestActivePrice,
        rooms: topCards.map((c) => ({
          id: c.id,
          roomNumber: c.roomNumber,
          name: c.name,
          capacity: c.capacity,
          pricePerNight: c.pricePerNight,
          facilities: c.facilities,
        })),
      },
    };
  }

  private async runHostelKnowledgeTool(): Promise<Record<string, unknown>> {
    const [settings, faqs] = await Promise.all([
      this.prisma.hostelSetting.findUnique({ where: { id: 1 } }),
      this.prisma.hostelFaq.findMany({
        where: { isActive: true },
        orderBy: [{ sortOrder: "asc" }, { id: "asc" }],
      }),
    ]);

    return {
      settings: settings
        ? {
            hostelName: settings.hostelName,
            address: settings.address,
            phone: settings.phone,
            email: settings.email,
            description: settings.description,
            checkinTime: settings.checkinTime,
            checkoutTime: settings.checkoutTime,
            policies: settings.policies,
          }
        : null,
      faqs: faqs.map((f) => ({
        category: f.category,
        question: f.question,
        answer: f.answer,
      })),
    };
  }

  async chat(
    input: ChatRequestInput,
    user?: AuthUser
  ): Promise<AiChatResultDto> {
    const startedAt = Date.now();
    const enterprise = new AiEnterpriseService(this.prisma);
    await enterprise.checkAndConsumeQuota(user?.id);

    const token = input.guestToken || crypto.randomUUID();

    let session = await this.prisma.chatSession.findUnique({
      where: { guestToken: token },
    });

    if (!session) {
      session = await this.prisma.chatSession.create({
        data: {
          guestToken: token,
          userId: user?.id ?? null,
          title: input.message.slice(0, 80),
        },
      });
    } else if (user?.id && session.userId === null) {
      session = await this.prisma.chatSession.update({
        where: { id: session.id },
        data: { userId: user.id },
      });
    }

    const priorMessages = await this.prisma.chatMessage.findMany({
      where: { sessionId: session.id },
      orderBy: { createdAt: "asc" },
    });

    await this.prisma.chatMessage.create({
      data: {
        sessionId: session.id,
        sender: "user",
        message: input.message,
      },
    });

    // Human-in-the-loop safety gate for transactional actions
    const hitl = enterprise.detectHitlConfirmationNeed(input.message);
    if (hitl.requiresConfirmation && hitl.promptMessage) {
      await this.prisma.chatMessage.create({
        data: {
          sessionId: session.id,
          sender: "assistant",
          message: hitl.promptMessage,
        },
      });
      await enterprise.recordLog({
        sessionId: session.id,
        userId: user?.id ?? null,
        model: env.GEMINI_MODEL,
        rawPrompt: input.message,
        toolsCalled: ["hitl_gate"],
        status: "success",
        latencyMs: Date.now() - startedAt,
      });
      return {
        sessionToken: session.guestToken,
        reply: hitl.promptMessage,
        recommendedRooms: [],
        requiresConfirmation: true,
        pendingAction: hitl.action,
      };
    }

    const recentHistory = priorMessages.slice(-CONTEXT_MESSAGE_LIMIT);
    const contents: GeminiContent[] = recentHistory.map((m) => ({
      role: m.sender === "user" ? "user" : "model",
      parts: [{ text: m.message }],
    }));
    contents.push({
      role: "user",
      parts: [{ text: input.message }],
    });

    const todayIso = formatUtcDate(new Date());
    const systemInstruction = buildSystemInstruction(todayIso);

    let recommendedRooms: RecommendedRoomCardDto[] = [];
    let finalReply = "";
    const toolsCalled: string[] = [];

    try {
      for (let step = 0; step < MAX_TOOL_ITERATIONS; step++) {
        const turn = await this.ai.generateTurn({
          systemInstruction,
          contents,
          tools: AI_TOOLS,
          temperature: 0.3,
        });

        if (turn.functionCalls.length === 0) {
          finalReply = turn.text;
          break;
        }

        // Preserve exact raw model parts (including Gemini 3.x thoughtSignature)
        contents.push({
          role: "model",
          parts:
            turn.rawModelParts.length > 0
              ? turn.rawModelParts
              : turn.functionCalls.map((fc) => ({
                  functionCall: { name: fc.name, args: fc.args },
                })),
        });

        const responseParts: GeminiPart[] = [];
        for (const fc of turn.functionCalls) {
          toolsCalled.push(fc.name);
          if (fc.name === "search_available_rooms") {
            const searchResult = await this.runSearchRoomsTool(fc.args);
            recommendedRooms = searchResult.cards;
            responseParts.push({
              functionResponse: {
                name: fc.name,
                response: searchResult.toolPayload,
              },
            });
          } else if (fc.name === "get_hostel_knowledge") {
            const kb = await this.runHostelKnowledgeTool();
            responseParts.push({
              functionResponse: {
                name: fc.name,
                response: kb,
              },
            });
          } else if (fc.name === "semantic_faq_search") {
            const qStr = typeof fc.args.query === "string" ? fc.args.query : input.message;
            const matches = await enterprise.semanticSearch(qStr);
            responseParts.push({
              functionResponse: {
                name: fc.name,
                response: { matches },
              },
            });
          } else if (fc.name === "get_analytics_summary") {
            if (user?.role !== "admin") {
              responseParts.push({
                functionResponse: {
                  name: fc.name,
                  response: { error: "Akses analitik hanya tersedia untuk admin." },
                },
              });
            } else {
              const qStr = typeof fc.args.question === "string" ? fc.args.question : input.message;
              const analytics = await enterprise.runReadOnlyNlAnalytics(qStr);
              responseParts.push({
                functionResponse: {
                  name: fc.name,
                  response: analytics,
                },
              });
            }
          } else {
            responseParts.push({
              functionResponse: {
                name: fc.name,
                response: { error: `Unknown tool: ${fc.name}` },
              },
            });
          }
        }

        contents.push({
          role: "user",
          parts: responseParts,
        });

        if (step === MAX_TOOL_ITERATIONS - 1 && !finalReply) {
          finalReply =
            recommendedRooms.length > 0
              ? `Berikut ${recommendedRooms.length} rekomendasi kamar yang sesuai dengan kriteria Anda.`
              : "Maaf, saya belum menemukan informasi yang sesuai. Silakan coba pertanyaan lain.";
        }
      }

      if (!finalReply) {
        finalReply =
          recommendedRooms.length > 0
            ? `Ditemukan ${recommendedRooms.length} kamar privat yang sesuai. Silakan pilih dari kartu di bawah ini.`
            : "Maaf, saya belum bisa memproses pertanyaan tersebut saat ini.";
      }

      await this.prisma.chatMessage.create({
        data: {
          sessionId: session.id,
          sender: "assistant",
          message: finalReply,
          recommendedRoomsJson:
            recommendedRooms.length > 0
              ? (recommendedRooms as unknown as Prisma.InputJsonValue)
              : undefined,
        },
      });

      await enterprise.recordLog({
        sessionId: session.id,
        userId: user?.id ?? null,
        model: env.GEMINI_MODEL,
        rawPrompt: input.message,
        toolsCalled,
        status: "success",
        latencyMs: Date.now() - startedAt,
      });

      return {
        sessionToken: session.guestToken,
        reply: finalReply,
        recommendedRooms,
      };
    } catch (err) {
      await enterprise.recordLog({
        sessionId: session.id,
        userId: user?.id ?? null,
        model: env.GEMINI_MODEL,
        rawPrompt: input.message,
        toolsCalled,
        status: "error",
        errorMessage: err instanceof Error ? err.message : "AI Error",
        latencyMs: Date.now() - startedAt,
      });
      throw err;
    }
  }

  async getSessionHistory(guestToken: string): Promise<AiSessionHistoryDto> {
    const session = await this.prisma.chatSession.findUnique({
      where: { guestToken },
    });

    if (!session) {
      return { sessionToken: guestToken, messages: [] };
    }

    const rows = await this.prisma.chatMessage.findMany({
      where: { sessionId: session.id },
      orderBy: { createdAt: "asc" },
    });

    return {
      sessionToken: session.guestToken,
      messages: rows.map((m) => ({
        id: m.id,
        sender: m.sender,
        message: m.message,
        recommendedRooms: parseStoredRecommendedRooms(m.recommendedRoomsJson),
        createdAt: m.createdAt.toISOString(),
      })),
    };
  }
}
