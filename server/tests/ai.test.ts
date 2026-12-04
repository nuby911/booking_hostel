import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createApp } from "../src/app";
import type { AiGateway, AiTurnInput, AiTurnResult } from "../src/config/gemini";
import { runSeed } from "../prisma/seed-data";
import { createMockPrisma, type MockPrismaClient } from "./helpers/mock-prisma";

describe("AI Hostel Assistant API (Tahap 4B)", () => {
  let prisma: MockPrismaClient;
  let generateTurn: ReturnType<typeof vi.fn<(input: AiTurnInput) => Promise<AiTurnResult>>>;
  let aiGateway: AiGateway;
  let app: ReturnType<typeof createApp>;

  beforeEach(async () => {
    prisma = createMockPrisma();
    await runSeed(prisma);
    generateTurn = vi.fn();
    aiGateway = { generateTurn };
    app = createApp(prisma, undefined, undefined, aiGateway);
  });

  it("rejects empty chat message with 400", async () => {
    await request(app)
      .post("/api/ai/chat")
      .send({ message: "   " })
      .expect(400);
  });

  it("allows anonymous guest chat, executes get_hostel_knowledge tool, and stores session history", async () => {
    generateTurn
      .mockResolvedValueOnce({
        text: "",
        functionCalls: [{ name: "get_hostel_knowledge", args: {} }],
        rawModelParts: [
          {
            functionCall: { name: "get_hostel_knowledge", args: {} },
            thoughtSignature: "sig-kb-1",
          },
        ],
      })
      .mockImplementationOnce(async (input) => {
        // Verify rawModelParts (with thoughtSignature) were preserved!
        const modelTurn = input.contents.find((c) => c.role === "model");
        expect(modelTurn?.parts[0]?.thoughtSignature).toBe("sig-kb-1");

        // Verify tool response received actual settings & FAQs from DB
        const lastTurn = input.contents[input.contents.length - 1];
        const fnResp = lastTurn.parts[0]?.functionResponse?.response as {
          settings: { hostelName: string; checkinTime: string };
          faqs: Array<{ question: string }>;
        };
        expect(fnResp.settings.hostelName).toBe("HOSTELIA");
        expect(fnResp.faqs.length).toBe(8);

        return {
          text: "Check-in mulai pukul 14:00 dan check-out pukul 12:00.",
          functionCalls: [],
          rawModelParts: [
            { text: "Check-in mulai pukul 14:00 dan check-out pukul 12:00." },
          ],
        };
      });

    const res = await request(app)
      .post("/api/ai/chat")
      .send({ message: "Jam check-in pukul berapa?" })
      .expect(200);

    expect(res.body.success).toBe(true);
    expect(res.body.data.sessionToken).toBeTruthy();
    expect(res.body.data.reply).toContain("14:00");
    expect(res.body.data.recommendedRooms).toEqual([]);

    const history = await request(app)
      .get(`/api/ai/sessions/${res.body.data.sessionToken}`)
      .expect(200);
    expect(history.body.data.messages).toHaveLength(2);
    expect(history.body.data.messages[0].sender).toBe("user");
    expect(history.body.data.messages[1].sender).toBe("assistant");
  });

  it("recommends real available rooms via search_available_rooms and links userId when logged in", async () => {
    const loginRes = await request(app)
      .post("/api/auth/login")
      .send({
        email: "nadia.putri@example.com",
        password: "GuestHostelia123!",
      })
      .expect(200);
    const guestTokenJwt = loginRes.body.data.token as string;
    const sessionUuid = "11111111-2222-4333-8444-555555555555";

    generateTurn
      .mockResolvedValueOnce({
        text: "",
        functionCalls: [
          {
            name: "search_available_rooms",
            args: {
              guests: 2,
              maxPrice: 250000,
              facilities: ["AC", "Wi-Fi"],
              checkIn: "2027-02-10",
              checkOut: "2027-02-12",
            },
          },
        ],
        rawModelParts: [
          {
            functionCall: {
              name: "search_available_rooms",
              args: {
                guests: 2,
                maxPrice: 250000,
                facilities: ["AC", "Wi-Fi"],
                checkIn: "2027-02-10",
                checkOut: "2027-02-12",
              },
            },
          },
        ],
      })
      .mockResolvedValueOnce({
        text: "Tersedia kamar Standard Double Rp 220.000/malam untuk 2 tamu.",
        functionCalls: [],
        rawModelParts: [
          {
            text: "Tersedia kamar Standard Double Rp 220.000/malam untuk 2 tamu.",
          },
        ],
      });

    const res = await request(app)
      .post("/api/ai/chat")
      .set("Authorization", `Bearer ${guestTokenJwt}`)
      .send({
        guestToken: sessionUuid,
        message: "Cari kamar 2 orang max 250rb ada AC dan Wi-Fi 10-12 Feb 2027",
      })
      .expect(200);

    expect(res.body.data.sessionToken).toBe(sessionUuid);
    expect(res.body.data.recommendedRooms).toHaveLength(1);
    expect(res.body.data.recommendedRooms[0].name).toBe("Standard Double");
    expect(res.body.data.recommendedRooms[0].pricePerNight).toBe(220000);
    expect(res.body.data.recommendedRooms[0].checkIn).toBe("2027-02-10");
    expect(res.body.data.recommendedRooms[0].checkOut).toBe("2027-02-12");

    // Verify userId was linked on session
    expect(prisma.__store.chatSessions[0].userId).toBe(
      loginRes.body.data.user.id
    );

    // Verify recommendedRooms persisted in session history
    const hist = await request(app)
      .get(`/api/ai/sessions/${sessionUuid}`)
      .expect(200);
    expect(hist.body.data.messages[1].recommendedRooms).toHaveLength(1);
    expect(hist.body.data.messages[1].recommendedRooms[0].roomNumber).toBe(
      "201"
    );
  });

  it("returns empty messages array for unknown guestToken", async () => {
    const res = await request(app)
      .get("/api/ai/sessions/aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee")
      .expect(200);
    expect(res.body.data.messages).toEqual([]);
  });
});
