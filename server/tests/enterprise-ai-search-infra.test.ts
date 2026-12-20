import bcrypt from "bcryptjs";
import request from "supertest";
import { beforeEach, describe, expect, it } from "vitest";
import { runSeed } from "../prisma/seed-data";
import { createApp } from "../src/app";
import type { AiGateway } from "../src/config/gemini";
import { sendUserNotification } from "../src/utils/notifications";
import { recordAuditLog } from "../src/utils/security";
import { createMockPrisma, type MockPrismaClient } from "./helpers/mock-prisma";

const fastHash = (plain: string) => bcrypt.hash(plain, 4);

describe("Enterprise AI, Ranked Search, Notifications & Backup/PITR Infrastructure", () => {
  let mockPrisma: MockPrismaClient;
  let aiGateway: AiGateway;
  let app: ReturnType<typeof createApp>;

  beforeEach(async () => {
    mockPrisma = createMockPrisma();
    await runSeed(mockPrisma, fastHash, new Date("2026-12-04T12:00:00.000Z"));
    aiGateway = {
      generateTurn: async () => ({
        text: "Berikut informasi resmi kamar HOSTELIA yang dapat Anda pilih.",
        functionCalls: [],
        rawModelParts: [],
      }),
    };
    app = createApp(mockPrisma, undefined, undefined, aiGateway);
  });

  async function login(email: string, password: string) {
    const res = await request(app).post("/api/auth/login").send({ email, password });
    return {
      token: res.body.data.token as string,
      user: res.body.data.user as { id: number; email: string },
    };
  }

  describe("AI Observability, PII Masking, Per-User Quota, HITL & Evaluation", () => {
    it("masks PII in ai_logs, enforces daily AI quota (429), and triggers HITL confirmation gate", async () => {
      const admin = await login("admin@hostelia.id", "AdminHostelia123!");
      const guest = await login("nadia.putri@example.com", "GuestHostelia123!");

      // Set guest daily AI limit to 2
      const setQuota = await request(app)
        .patch(`/api/ai/quotas/${guest.user.id}`)
        .set("Authorization", `Bearer ${admin.token}`)
        .send({ dailyLimit: 2 });
      expect(setQuota.status).toBe(200);

      // 1st prompt contains email, phone & 16-digit NIK -> must be masked in aiLogs
      const p1 = await request(app)
        .post("/api/ai/chat")
        .set("Authorization", `Bearer ${guest.token}`)
        .send({
          message: "Saya email nadia@example.com nomor 081234567890 NIK 3273011205980001 tanya kamar.",
        });
      expect(p1.status).toBe(200);
      expect(mockPrisma.__store.aiLogs.length).toBe(1);
      const masked = mockPrisma.__store.aiLogs[0].promptMasked;
      expect(masked).not.toContain("nadia@example.com");
      expect(masked).not.toContain("3273011205980001");

      // 2nd prompt tests HITL gate
      const p2 = await request(app)
        .post("/api/ai/chat")
        .set("Authorization", `Bearer ${guest.token}`)
        .send({ message: "Tolong langsung pesan kamar untuk saya besok." });
      expect(p2.status).toBe(200);
      expect(p2.body.data.requiresConfirmation).toBe(true);
      expect(p2.body.data.pendingAction).toBe("CREATE_RESERVATION");

      // 3rd prompt exceeds quota -> 429
      const p3 = await request(app)
        .post("/api/ai/chat")
        .set("Authorization", `Bearer ${guest.token}`)
        .send({ message: "Halo lagi" });
      expect(p3.status).toBe(429);
    });

    it("supports semantic TF-IDF search, safe NL analytics, cached summary flagging & 20-question evaluation", async () => {
      const admin = await login("admin@hostelia.id", "AdminHostelia123!");

      const sem = await request(app).get("/api/ai/semantic-search?q=parkir+motor+aman");
      expect(sem.status).toBe(200);
      expect(sem.body.data.length).toBeGreaterThan(0);

      const nl = await request(app)
        .post("/api/ai/nl-analytics")
        .set("Authorization", `Bearer ${admin.token}`)
        .send({ question: "Berapa pendapatan bulan ini dan kamar aktif?" });
      expect(nl.status).toBe(200);
      expect(nl.body.data.mode).toBe("read_only_safe_view");

      const sum1 = await request(app)
        .get("/api/ai/summary?periodKey=2026-12")
        .set("Authorization", `Bearer ${admin.token}`);
      expect(sum1.status).toBe(200);
      expect(sum1.body.data.cached).toBe(false);

      const sum2 = await request(app)
        .get("/api/ai/summary?periodKey=2026-12")
        .set("Authorization", `Bearer ${admin.token}`);
      expect(sum2.body.data.cached).toBe(true);

      const flag = await request(app)
        .post("/api/ai/summary/flag")
        .set("Authorization", `Bearer ${admin.token}`)
        .send({ periodKey: "2026-12", note: "Angka belum termasuk promo Desember" });
      expect(flag.status).toBe(200);
      expect(flag.body.data.flaggedInaccurate).toBe(true);

      const evalRes = await request(app)
        .post("/api/ai/evaluate")
        .set("Authorization", `Bearer ${admin.token}`);
      expect(evalRes.status).toBe(200);
      expect(evalRes.body.data.totalQuestions).toBe(20);
      expect(evalRes.body.data.passRatePct).toBe(100);
    });
  });

  describe("Ranked Search, Notifications & Backup/PITR/Health", () => {
    it("searches rooms with relevance scoring, pagination, TTL caching, and excludes soft-deleted rooms", async () => {
      const admin = await login("admin@hostelia.id", "AdminHostelia123!");
      const s1 = await request(app).get("/api/rooms/search?q=Standard&page=1&limit=2");
      expect(s1.status).toBe(200);
      expect(s1.body.data.cached).toBe(false);
      expect(s1.body.data.pagination.page).toBe(1);
      expect(s1.body.data.items.length).toBeLessThanOrEqual(2);

      const s2 = await request(app).get("/api/rooms/search?q=Standard&page=1&limit=2");
      expect(s2.body.data.cached).toBe(true);

      // Soft-delete first room and ensure public list & detail hide it
      const allRooms = await request(app).get("/api/rooms");
      const targetId = allRooms.body.data[0].id as number;
      await request(app)
        .patch(`/api/admin/rooms/${targetId}/soft-delete`)
        .set("Authorization", `Bearer ${admin.token}`);

      const detail = await request(app).get(`/api/rooms/${targetId}`);
      expect(detail.status).toBe(404);
    });

    it("manages notifications and respects opt-out preferences", async () => {
      const guest = await login("nadia.putri@example.com", "GuestHostelia123!");

      const listRes = await request(app)
        .get("/api/notifications")
        .set("Authorization", `Bearer ${guest.token}`);
      expect(listRes.status).toBe(200);

      const readAll = await request(app)
        .post("/api/notifications/read-all")
        .set("Authorization", `Bearer ${guest.token}`);
      expect(readAll.status).toBe(200);

      // Disable security notifications and confirm sendUserNotification suppresses new ones
      await request(app)
        .patch("/api/notifications/preferences")
        .set("Authorization", `Bearer ${guest.token}`)
        .send({ enableSecurity: false });

      await sendUserNotification(mockPrisma, {
        userId: guest.user.id,
        category: "security",
        title: "Tes Supresi",
        message: "Tidak boleh tersimpan ketika enableSecurity false",
      });
      expect(mockPrisma.__store.notifications.some((n) => n.title === "Tes Supresi")).toBe(false);
    });

    it("serves health, OpenAPI docs, holidays, background jobs, snapshot backup/restore & PITR replay", async () => {
      const admin = await login("admin@hostelia.id", "AdminHostelia123!");

      const statusRes = await request(app).get("/api/status");
      expect(statusRes.status).toBe(200);
      expect(statusRes.body.data.database).toBe("connected");

      const docsRes = await request(app).get("/api/docs");
      expect(docsRes.status).toBe(200);
      expect(docsRes.body.data.openapi).toBe("3.0.3");

      const holidaysRes = await request(app).get("/api/hostel/holidays?year=2026");
      expect(holidaysRes.status).toBe(200);
      expect(holidaysRes.body.data.holidays.length).toBeGreaterThan(0);

      const healthAdmin = await request(app)
        .get("/api/admin/system/health")
        .set("Authorization", `Bearer ${admin.token}`);
      expect(healthAdmin.status).toBe(200);

      // Background job queue + execute
      const qJob = await request(app)
        .post("/api/admin/system/jobs")
        .set("Authorization", `Bearer ${admin.token}`)
        .send({ jobType: "refresh_daily_revenue" });
      expect(qJob.status).toBe(201);

      const runJobs = await request(app)
        .post("/api/admin/system/jobs/run")
        .set("Authorization", `Bearer ${admin.token}`);
      expect(runJobs.status).toBe(200);
      expect(runJobs.body.data.processed).toBe(1);
      expect(runJobs.body.data.jobs[0].status).toBe("completed");

      // Backup snapshot export -> reject tampered checksum -> dryRun -> real restore
      const backupRes = await request(app)
        .get("/api/admin/system/backup")
        .set("Authorization", `Bearer ${admin.token}`);
      expect(backupRes.status).toBe(200);
      const snapshot = backupRes.body.data;

      const badRestore = await request(app)
        .post("/api/admin/system/restore")
        .set("Authorization", `Bearer ${admin.token}`)
        .send({ snapshot: { ...snapshot, checksumSha256: "tampered_checksum" }, dryRun: true });
      expect(badRestore.status).toBe(400);

      const dryRestore = await request(app)
        .post("/api/admin/system/restore")
        .set("Authorization", `Bearer ${admin.token}`)
        .send({ snapshot, dryRun: true });
      expect(dryRestore.status).toBe(200);
      expect(dryRestore.body.data.verifiedChecksum).toBe(true);

      const realRestore = await request(app)
        .post("/api/admin/system/restore")
        .set("Authorization", `Bearer ${admin.token}`)
        .send({ snapshot, dryRun: false });
      expect(realRestore.status).toBe(200);

      // Point-In-Time Recovery replay preview
      await recordAuditLog(mockPrisma, {
        actorId: admin.user.id,
        tableName: "rooms",
        recordId: "1",
        action: "UPDATE",
        newData: { pricePerNight: 175000 },
      });
      const pitrRes = await request(app)
        .post("/api/admin/system/pitr-preview")
        .set("Authorization", `Bearer ${admin.token}`)
        .send({ targetTimestamp: new Date(Date.now() + 60_000).toISOString(), tableName: "rooms" });
      expect(pitrRes.status).toBe(200);
      expect(pitrRes.body.data.replayedEvents).toBeGreaterThanOrEqual(1);
    });
  });
});
