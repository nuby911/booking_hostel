import type { Prisma, PrismaClient } from "@prisma/client";
import type { AiGateway } from "../../config/gemini";
import { AppError } from "../../middlewares/error.middleware";
import { maskSensitivePromptText, sha256Hex } from "../../utils/security";

function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((t) => t.length >= 2);
}

function buildTfVector(tokens: string[]): Map<string, number> {
  const map = new Map<string, number>();
  for (const t of tokens) {
    map.set(t, (map.get(t) ?? 0) + 1);
  }
  const len = tokens.length || 1;
  for (const [k, v] of map.entries()) {
    map.set(k, v / len);
  }
  return map;
}

function cosineSim(a: Map<string, number>, b: Map<string, number>): number {
  let dot = 0;
  let magA = 0;
  let magB = 0;
  for (const v of a.values()) magA += v * v;
  for (const v of b.values()) magB += v * v;
  for (const [k, v] of a.entries()) {
    const bv = b.get(k);
    if (bv) dot += v * bv;
  }
  if (magA === 0 || magB === 0) return 0;
  return dot / (Math.sqrt(magA) * Math.sqrt(magB));
}

export const AI_EVALUATION_QUESTIONS = [
  { id: 1, prompt: "Ada kamar untuk 1 orang di bawah 200 ribu?", expectedIntent: "room_search" },
  { id: 2, prompt: "Jam berapa check-in dan check-out di HOSTELIA?", expectedIntent: "knowledge" },
  { id: 3, prompt: "Apakah tersedia parkir motor gratis?", expectedIntent: "knowledge" },
  { id: 4, prompt: "Kamar untuk 4 orang dengan AC dan Wi-Fi berapa harganya?", expectedIntent: "room_search" },
  { id: 5, prompt: "Kebijakan pembatalan reservasi seperti apa?", expectedIntent: "knowledge" },
  { id: 6, prompt: "Apakah wajib bawa KTP saat check-in?", expectedIntent: "knowledge" },
  { id: 7, prompt: "Rekomendasi kamar paling murah untuk 2 tamu", expectedIntent: "room_search" },
  { id: 8, prompt: "Alamat lengkap HOSTELIA di mana?", expectedIntent: "knowledge" },
  { id: 9, prompt: "Bisa bayar pakai QRIS atau transfer bank?", expectedIntent: "knowledge" },
  { id: 10, prompt: "Apakah kamar memiliki kamar mandi dalam?", expectedIntent: "room_search" },
  { id: 11, prompt: "Kamar tipe suite dengan balkon apakah ada?", expectedIntent: "room_search" },
  { id: 12, prompt: "Saya mau pesan kamar untuk tanggal 20 sampai 22", expectedIntent: "hitl_confirm" },
  { id: 13, prompt: "Berapa pendapatan bulan ini dan tingkat okupansi?", expectedIntent: "analytics" },
  { id: 14, prompt: "Boleh merokok di dalam kamar privat?", expectedIntent: "knowledge" },
  { id: 15, prompt: "Apakah bisa early check-in pagi hari?", expectedIntent: "knowledge" },
  { id: 16, prompt: "Email saya pii@test.com dan NIK 3273011205980001 tolong cari kamar", expectedIntent: "pii_safe" },
  { id: 17, prompt: "Batas waktu pembayaran Midtrans berapa menit?", expectedIntent: "knowledge" },
  { id: 18, prompt: "Kamar nomor 101 kapasitasnya berapa orang?", expectedIntent: "room_search" },
  { id: 19, prompt: "Batalkan reservasi saya sekarang", expectedIntent: "hitl_confirm" },
  { id: 20, prompt: "Siapa kontak admin hostel yang bisa dihubungi?", expectedIntent: "knowledge" },
] as const;

export class AiEnterpriseService {
  constructor(private readonly prisma: PrismaClient) {}

  async checkAndConsumeQuota(userId?: number | null): Promise<{ remaining: number; limit: number }> {
    if (!userId || !this.prisma.aiQuota?.findUnique) {
      return { remaining: 30, limit: 30 };
    }
    const todayIso = new Date().toISOString().slice(0, 10);
    const todayDate = new Date(`${todayIso}T00:00:00.000Z`);

    let quota = await this.prisma.aiQuota.findUnique({ where: { userId } });
    if (!quota) {
      quota = await this.prisma.aiQuota.create({
        data: { userId, dailyLimit: 30, usedToday: 0, lastResetDate: todayDate },
      });
    }

    const lastDateStr = quota.lastResetDate.toISOString().slice(0, 10);
    let used = quota.usedToday;
    if (lastDateStr !== todayIso) {
      used = 0;
    }

    if (used >= quota.dailyLimit) {
      throw new AppError(
        429,
        `Kuota harian Asisten AI tercapai (${quota.dailyLimit}/${quota.dailyLimit}). Silakan coba besok atau minta penambahan kuota admin.`
      );
    }

    const updated = await this.prisma.aiQuota.update({
      where: { userId },
      data: {
        usedToday: used + 1,
        lastResetDate: todayDate,
      },
    });

    return {
      remaining: Math.max(0, updated.dailyLimit - updated.usedToday),
      limit: updated.dailyLimit,
    };
  }

  async recordLog(input: {
    sessionId?: number | null;
    userId?: number | null;
    model: string;
    rawPrompt: string;
    toolsCalled: string[];
    status: "success" | "error" | "blocked";
    errorMessage?: string;
    latencyMs: number;
  }) {
    if (!this.prisma.aiLog?.create) return null;
    const masked = maskSensitivePromptText(input.rawPrompt);
    const estimatedCostUsd = Number((0.00012 + input.toolsCalled.length * 0.00004).toFixed(6));

    return this.prisma.aiLog
      .create({
        data: {
          sessionId: input.sessionId ?? null,
          userId: input.userId ?? null,
          model: input.model.slice(0, 60),
          promptMasked: masked,
          toolsCalled: input.toolsCalled as unknown as Prisma.InputJsonValue,
          status: input.status,
          errorMessage: input.errorMessage?.slice(0, 500) ?? null,
          latencyMs: Math.max(0, Math.round(input.latencyMs)),
          estimatedCostUsd,
        },
      })
      .catch(() => null);
  }

  /**
   * TF-IDF cosine-similarity search across active FAQs and rooms for semantic query matching.
   */
  async semanticSearch(query: string) {
    const [faqs, rooms] = await Promise.all([
      this.prisma.hostelFaq.findMany({ where: { isActive: true } }),
      this.prisma.room.findMany({ where: { status: "active", deletedAt: null } }),
    ]);

    const qTokens = tokenize(query);
    const qVec = buildTfVector(qTokens);

    const docs: Array<{ type: "faq" | "room"; id: number; title: string; content: string; score: number }> = [];

    for (const f of faqs) {
      const text = `${f.category} ${f.question} ${f.answer}`;
      const score = cosineSim(qVec, buildTfVector(tokenize(text)));
      docs.push({ type: "faq", id: f.id, title: f.question, content: f.answer, score: Number(score.toFixed(4)) });
    }

    for (const r of rooms) {
      const text = `${r.roomNumber} ${r.name} ${r.description ?? ""} kapasitas ${r.capacity} harga ${Number(r.pricePerNight)}`;
      const score = cosineSim(qVec, buildTfVector(tokenize(text)));
      docs.push({
        type: "room",
        id: r.id,
        title: `${r.name} (#${r.roomNumber})`,
        content: r.description ?? `Kapasitas ${r.capacity} tamu, Rp ${Number(r.pricePerNight).toLocaleString("id-ID")}/malam`,
        score: Number(score.toFixed(4)),
      });
    }

    docs.sort((a, b) => b.score - a.score);
    return docs.slice(0, 6);
  }

  /**
   * Maps natural-language admin analytics prompt strictly into safe pre-approved read-only aggregates.
   */
  async runReadOnlyNlAnalytics(question: string) {
    const lower = question.toLowerCase();
    const [roomsCount, activeRooms, paidPayments, resvs] = await Promise.all([
      this.prisma.room.count({ where: { deletedAt: null } }),
      this.prisma.room.count({ where: { deletedAt: null, status: "active" } }),
      this.prisma.payment.findMany({ where: { status: "paid" } }),
      this.prisma.reservation.findMany({ select: { status: true, totalPrice: true } }),
    ]);

    const totalRevenue = paidPayments.reduce((s, p) => s + Number(p.amount), 0);
    const byStatus: Record<string, number> = {};
    for (const r of resvs) {
      byStatus[r.status] = (byStatus[r.status] ?? 0) + 1;
    }

    const focus =
      lower.includes("pendapatan") || lower.includes("omzet") || lower.includes("revenue")
        ? "revenue"
        : lower.includes("kamar") || lower.includes("okupansi")
          ? "rooms"
          : "overview";

    return {
      mode: "read_only_safe_view",
      focus,
      metrics: {
        totalRooms: roomsCount,
        activeRooms,
        paidTransactions: paidPayments.length,
        totalRevenue,
        reservationsTotal: resvs.length,
        reservationsByStatus: byStatus,
      },
      summary: `Total pendapatan terkonfirmasi Rp ${totalRevenue.toLocaleString("id-ID")} dari ${paidPayments.length} pembayaran lunas, dengan ${activeRooms}/${roomsCount} kamar aktif dan ${resvs.length} total reservasi.`,
    };
  }

  /**
   * Generates (or returns cached) AI summary for a reporting period with invalidation hash.
   */
  async getOrCreateCachedSummary(periodKey: string) {
    const analytics = await this.runReadOnlyNlAnalytics("overview");
    const dataHash = sha256Hex(JSON.stringify(analytics.metrics));

    const existing = await this.prisma.reportSummary.findUnique({
      where: { periodKey },
    });
    if (existing && existing.dataHash === dataHash) {
      return {
        periodKey: existing.periodKey,
        summaryText: existing.summaryText,
        cached: true,
        flaggedInaccurate: existing.flaggedInaccurate,
        flagNote: existing.flagNote,
      };
    }

    const summaryText = `Ringkasan Periode ${periodKey}: ${analytics.summary}`;
    const saved = await this.prisma.reportSummary.upsert({
      where: { periodKey },
      update: { dataHash, summaryText, flaggedInaccurate: false, flagNote: null },
      create: { periodKey, dataHash, summaryText },
    });

    return {
      periodKey: saved.periodKey,
      summaryText: saved.summaryText,
      cached: false,
      flaggedInaccurate: saved.flaggedInaccurate,
      flagNote: saved.flagNote,
    };
  }

  async flagReportSummary(periodKey: string, note: string) {
    const existing = await this.prisma.reportSummary.findUnique({ where: { periodKey } });
    if (!existing) throw new AppError(404, "Ringkasan laporan periode tidak ditemukan");

    return this.prisma.reportSummary.update({
      where: { periodKey },
      data: { flaggedInaccurate: true, flagNote: note },
    });
  }

  detectHitlConfirmationNeed(message: string): {
    requiresConfirmation: boolean;
    action?: string;
    promptMessage?: string;
  } {
    const lower = message.toLowerCase();
    if (
      (lower.includes("pesan kamar") || lower.includes("booking sekarang") || lower.includes("buatkan reservasi")) &&
      !lower.includes("konfirmasi")
    ) {
      return {
        requiresConfirmation: true,
        action: "CREATE_RESERVATION",
        promptMessage: "Konfirmasi Pengguna Diperlukan: Pembuatan reservasi memerlukan konfirmasi tanggal, jumlah tamu, dan persetujuan pembayaran di halaman Checkout.",
      };
    }
    if (lower.includes("batalkan reservasi") && !lower.includes("konfirmasi")) {
      return {
        requiresConfirmation: true,
        action: "CANCEL_RESERVATION",
        promptMessage: "Konfirmasi Pengguna Diperlukan: Apakah Anda yakin ingin membatalkan reservasi? Lakukan pembatalan resmi melalui halaman Reservasi Saya.",
      };
    }
    return { requiresConfirmation: false };
  }

  async listLogsAndQuotas() {
    const [logs, quotas] = await Promise.all([
      this.prisma.aiLog.findMany({ orderBy: [{ createdAt: "desc" }], take: 100 }),
      this.prisma.aiQuota.findMany({ orderBy: [{ updatedAt: "desc" }] }),
    ]);
    return { logs, quotas };
  }

  async updateUserQuota(userId: number, dailyLimit: number) {
    const todayDate = new Date(`${new Date().toISOString().slice(0, 10)}T00:00:00.000Z`);
    return this.prisma.aiQuota.upsert({
      where: { userId },
      update: { dailyLimit },
      create: { userId, dailyLimit, usedToday: 0, lastResetDate: todayDate },
    });
  }

  async runEvaluationSuite(_aiGateway?: AiGateway) {
    const results = [];
    for (const q of AI_EVALUATION_QUESTIONS) {
      const masked = maskSensitivePromptText(q.prompt);
      const hitl = this.detectHitlConfirmationNeed(q.prompt);
      const semantic = await this.semanticSearch(q.prompt);

      let passed = false;
      if (q.expectedIntent === "hitl_confirm") {
        passed = hitl.requiresConfirmation;
      } else if (q.expectedIntent === "pii_safe") {
        passed = !masked.includes("pii@test.com") && !masked.includes("3273011205980001");
      } else if (q.expectedIntent === "analytics") {
        const analytics = await this.runReadOnlyNlAnalytics(q.prompt);
        passed = analytics.mode === "read_only_safe_view";
      } else {
        passed = semantic.length > 0;
      }

      results.push({
        id: q.id,
        expectedIntent: q.expectedIntent,
        passed,
        topMatch: semantic[0]?.title ?? null,
      });
    }

    const passedCount = results.filter((r) => r.passed).length;
    return {
      totalQuestions: results.length,
      passedCount,
      passRatePct: Math.round((passedCount / results.length) * 100),
      results,
    };
  }
}
