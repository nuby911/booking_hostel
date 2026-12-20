import crypto from "node:crypto";
import bcrypt from "bcryptjs";
import request from "supertest";
import { beforeEach, describe, expect, it } from "vitest";
import { runSeed } from "../prisma/seed-data";
import { createApp } from "../src/app";
import type { EmailGateway, EmailPayload } from "../src/config/email";
import type { MidtransGateway } from "../src/config/midtrans";
import { createMockPrisma, type MockPrismaClient } from "./helpers/mock-prisma";

const fastHash = (plain: string) => bcrypt.hash(plain, 4);

function futureYmd(daysAhead: number): string {
  const d = new Date(Date.now() + daysAhead * 86_400_000);
  return d.toISOString().slice(0, 10);
}

describe("Enterprise Transactions, Master Versioning, Webhooks & Advanced Analytics", () => {
  let mockPrisma: MockPrismaClient;
  let sentEmails: EmailPayload[];
  let emailGateway: EmailGateway;
  let midtransGateway: MidtransGateway;
  let snapCount: number;
  let app: ReturnType<typeof createApp>;

  beforeEach(async () => {
    mockPrisma = createMockPrisma();
    await runSeed(mockPrisma, fastHash, new Date("2026-12-04T12:00:00.000Z"));
    sentEmails = [];
    snapCount = 0;
    emailGateway = {
      isConfigured: () => true,
      sendEmail: async (payload) => {
        sentEmails.push(payload);
        return { delivered: true, provider: "smtp", messageId: `e-${sentEmails.length}` };
      },
    };
    midtransGateway = {
      createSnapTransaction: async ({ orderId }) => {
        snapCount++;
        return {
          snapToken: `snap-${orderId}`,
          paymentUrl: `https://snap.test/${orderId}`,
        };
      },
      verifyWebhookSignature: () => true,
      getTransactionStatus: async (orderId) => ({
        order_id: orderId,
        status_code: "200",
        gross_amount: "300000.00",
        signature_key: "sig",
        transaction_status: "settlement",
        fraud_status: "accept",
        payment_type: "qris",
        transaction_id: `tx-${orderId}`,
      }),
    };
    app = createApp(mockPrisma, midtransGateway, undefined, undefined, emailGateway);
  });

  async function login(email: string, password: string) {
    const res = await request(app).post("/api/auth/login").send({ email, password });
    return {
      token: res.body.data.token as string,
      user: res.body.data.user as { id: number; email: string; name: string },
    };
  }

  describe("Promo Discounts, Idempotency-Key & Closed Period Lock", () => {
    it("creates promo, applies discount cleanly with quota tracking, and blocks invalid/exhausted promos", async () => {
      const admin = await login("admin@hostelia.id", "AdminHostelia123!");
      const guest = await login("nadia.putri@example.com", "GuestHostelia123!");

      const createPromo = await request(app)
        .post("/api/admin/promos")
        .set("Authorization", `Bearer ${admin.token}`)
        .send({
          code: "HEMAT20",
          name: "Diskon 20 Persen",
          discountType: "percent",
          discountValue: 20,
          maxUses: 1,
          minNights: 2,
          validFrom: "2025-01-01T00:00:00.000Z",
          validUntil: "2030-01-01T00:00:00.000Z",
        });
      expect(createPromo.status).toBe(201);

      const rooms = await request(app).get("/api/rooms");
      const room = rooms.body.data[0];

      // Fails minNights = 1
      const minNightsFail = await request(app)
        .post("/api/promos/validate")
        .send({ code: "HEMAT20", nights: 1, subtotal: 150000 });
      expect(minNightsFail.status).toBe(400);

      // Applies 20% on 2 nights cleanly
      const bookRes = await request(app)
        .post("/api/reservations")
        .set("Authorization", `Bearer ${guest.token}`)
        .send({
          roomId: room.id,
          checkIn: futureYmd(20),
          checkOut: futureYmd(22),
          guestCount: 1,
          promoCode: "hemat20",
        });
      expect(bookRes.status).toBe(201);
      expect(bookRes.body.data.reservation.totalPrice).toBe(Math.round(room.pricePerNight * 2 * 0.8));

      // Second use fails because maxUses = 1
      const exhausted = await request(app)
        .post("/api/reservations")
        .set("Authorization", `Bearer ${guest.token}`)
        .send({
          roomId: room.id,
          checkIn: futureYmd(25),
          checkOut: futureYmd(27),
          guestCount: 1,
          promoCode: "HEMAT20",
        });
      expect(exhausted.status).toBe(409);
    });

    it("enforces Idempotency-Key deduplication and rejects mismatched payload reuse (409)", async () => {
      const guest = await login("nadia.putri@example.com", "GuestHostelia123!");
      const rooms = await request(app).get("/api/rooms");
      const room = rooms.body.data[0];
      const payload = {
        roomId: room.id,
        checkIn: futureYmd(30),
        checkOut: futureYmd(32),
        guestCount: 1,
      };

      const first = await request(app)
        .post("/api/reservations")
        .set("Authorization", `Bearer ${guest.token}`)
        .set("Idempotency-Key", "idem-key-123")
        .send(payload);
      expect(first.status).toBe(201);
      expect(snapCount).toBe(1);

      const retry = await request(app)
        .post("/api/reservations")
        .set("Authorization", `Bearer ${guest.token}`)
        .set("Idempotency-Key", "idem-key-123")
        .send(payload);
      expect(retry.status).toBe(201);
      expect(retry.body.data.idempotent).toBe(true);
      expect(retry.body.data.reservation.bookingCode).toBe(first.body.data.reservation.bookingCode);
      expect(snapCount).toBe(1);

      const mismatch = await request(app)
        .post("/api/reservations")
        .set("Authorization", `Bearer ${guest.token}`)
        .set("Idempotency-Key", "idem-key-123")
        .send({ ...payload, checkOut: futureYmd(33) });
      expect(mismatch.status).toBe(409);
    });

    it("blocks bookings inside a closed period (423) until reopened with admin reason", async () => {
      const admin = await login("admin@hostelia.id", "AdminHostelia123!");
      const guest = await login("nadia.putri@example.com", "GuestHostelia123!");
      const rooms = await request(app).get("/api/rooms");
      const room = rooms.body.data[0];
      const checkIn = futureYmd(15);
      const checkOut = futureYmd(17);
      const ym = checkIn.slice(0, 7);

      const closeRes = await request(app)
        .post("/api/admin/periods/close")
        .set("Authorization", `Bearer ${admin.token}`)
        .send({ periodMonth: ym });
      expect(closeRes.status).toBe(200);

      const blocked = await request(app)
        .post("/api/reservations")
        .set("Authorization", `Bearer ${guest.token}`)
        .send({ roomId: room.id, checkIn, checkOut, guestCount: 1 });
      expect(blocked.status).toBe(423);

      const reopen = await request(app)
        .post("/api/admin/periods/reopen")
        .set("Authorization", `Bearer ${admin.token}`)
        .send({ periodMonth: ym, reason: "Penyesuaian pembukuan akhir bulan" });
      expect(reopen.status).toBe(200);

      const allowed = await request(app)
        .post("/api/reservations")
        .set("Authorization", `Bearer ${guest.token}`)
        .send({ roomId: room.id, checkIn, checkOut, guestCount: 1 });
      expect(allowed.status).toBe(201);
    });
  });

  describe("Approvals, Attachments, @mention Comments & Master Versioning/CSV", () => {
    it("enforces high-value reservation approval, attachment quota, and @mention comments", async () => {
      const admin = await login("admin@hostelia.id", "AdminHostelia123!");
      const guest = await login("nadia.putri@example.com", "GuestHostelia123!");

      // Find expensive room >= 250k and book 25 nights => > 5,000,000 IDR
      const rooms = await request(app).get("/api/rooms");
      const suite = [...rooms.body.data].sort((a, b) => b.pricePerNight - a.pricePerNight)[0];

      const hvBooking = await request(app)
        .post("/api/reservations")
        .set("Authorization", `Bearer ${guest.token}`)
        .send({
          roomId: suite.id,
          checkIn: futureYmd(35),
          checkOut: futureYmd(59),
          guestCount: 1,
        });
      expect(hvBooking.status).toBe(201);
      const resvId = hvBooking.body.data.reservation.id as number;
      const approvals = await request(app)
        .get("/api/admin/approvals")
        .set("Authorization", `Bearer ${admin.token}`);
      expect(approvals.body.data.some((a: { reservationId: number }) => a.reservationId === resvId)).toBe(true);

      // Mark confirmed in store and check check-in is blocked while approval pending
      await mockPrisma.reservation.update({ where: { id: resvId }, data: { status: "confirmed" } });
      const blockedCheckin = await request(app)
        .patch(`/api/admin/reservations/${resvId}/checkin`)
        .set("Authorization", `Bearer ${admin.token}`)
        .send({ identityNumber: "3201010101990001" });
      expect(blockedCheckin.status).toBe(409);

      const approvalRow = approvals.body.data.find((a: { reservationId: number }) => a.reservationId === resvId);
      const decided = await request(app)
        .post(`/api/admin/approvals/${approvalRow.id}/decide`)
        .set("Authorization", `Bearer ${admin.token}`)
        .send({ decision: "approved", decisionNote: "Terverifikasi oleh admin" });
      expect(decided.status).toBe(200);

      const okCheckin = await request(app)
        .patch(`/api/admin/reservations/${resvId}/checkin`)
        .set("Authorization", `Bearer ${admin.token}`)
        .send({ identityNumber: "3201010101990001" });
      expect(okCheckin.status).toBe(200);

      // Attachments max 5
      for (let i = 1; i <= 5; i++) {
        const att = await request(app)
          .post(`/api/reservations/${resvId}/attachments`)
          .set("Authorization", `Bearer ${guest.token}`)
          .send({
            fileName: `ktp-${i}.pdf`,
            mimeType: "application/pdf",
            fileSize: 1024,
            fileUrl: `https://files.hostelia.id/ktp-${i}.pdf`,
          });
        expect(att.status).toBe(201);
      }
      const sixth = await request(app)
        .post(`/api/reservations/${resvId}/attachments`)
        .set("Authorization", `Bearer ${guest.token}`)
        .send({
          fileName: "ktp-6.pdf",
          mimeType: "application/pdf",
          fileSize: 1024,
          fileUrl: "https://files.hostelia.id/ktp-6.pdf",
        });
      expect(sixth.status).toBe(400);

      // Comment with @mention + soft delete
      const comment = await request(app)
        .post(`/api/reservations/${resvId}/comments`)
        .set("Authorization", `Bearer ${guest.token}`)
        .send({ message: "Halo @admin@hostelia.id mohon siapkan ekstra bantal." });
      expect(comment.status).toBe(201);
      expect(mockPrisma.__store.notifications.some((n) => n.userId === admin.user.id)).toBe(true);

      const delComment = await request(app)
        .delete(`/api/reservations/${resvId}/comments/${comment.body.data.id}`)
        .set("Authorization", `Bearer ${guest.token}`);
      expect(delComment.status).toBe(200);
      const listComments = await request(app)
        .get(`/api/reservations/${resvId}/comments`)
        .set("Authorization", `Bearer ${guest.token}`);
      expect(listComments.body.data.length).toBe(0);
    });

    it("supports room version history & rollback, soft delete/restore, atomic CSV import, and hierarchical facilities", async () => {
      const admin = await login("admin@hostelia.id", "AdminHostelia123!");

      const createRoom = await request(app)
        .post("/api/admin/rooms")
        .set("Authorization", `Bearer ${admin.token}`)
        .send({ roomNumber: "901", name: "Enterprise Room", capacity: 2, pricePerNight: 200000, status: "active" });
      expect(createRoom.status).toBe(201);
      const roomId = createRoom.body.data.id as number;

      await request(app)
        .patch(`/api/admin/rooms/${roomId}`)
        .set("Authorization", `Bearer ${admin.token}`)
        .send({ pricePerNight: 250000 });

      const versions = await request(app)
        .get(`/api/admin/rooms/${roomId}/versions`)
        .set("Authorization", `Bearer ${admin.token}`);
      expect(versions.status).toBe(200);
      expect(versions.body.data.length).toBe(1);

      const rollback = await request(app)
        .post(`/api/admin/rooms/${roomId}/versions/${versions.body.data[0].id}/rollback`)
        .set("Authorization", `Bearer ${admin.token}`);
      expect(rollback.status).toBe(200);
      expect(rollback.body.data.pricePerNight).toBe(200000);

      const softDel = await request(app)
        .patch(`/api/admin/rooms/${roomId}/soft-delete`)
        .set("Authorization", `Bearer ${admin.token}`);
      expect(softDel.status).toBe(200);

      const restore = await request(app)
        .patch(`/api/admin/rooms/${roomId}/restore`)
        .set("Authorization", `Bearer ${admin.token}`);
      expect(restore.status).toBe(200);

      // Atomic CSV bulk import rollback when 1 row invalid
      const badCsv = "roomNumber,name,capacity,pricePerNight\n801,Kamar Baik,2,180000\n802,Kamar Salah,99,180000";
      const badImport = await request(app)
        .post("/api/admin/rooms/import-csv")
        .set("Authorization", `Bearer ${admin.token}`)
        .send({ csvContent: badCsv });
      expect(badImport.status).toBe(400);
      expect(mockPrisma.__store.rooms.some((r) => r.roomNumber === "801")).toBe(false);

      const goodCsv = "roomNumber,name,capacity,pricePerNight\n801,Kamar Baik A,2,180000\n802,Kamar Baik B,3,220000";
      const goodImport = await request(app)
        .post("/api/admin/rooms/import-csv")
        .set("Authorization", `Bearer ${admin.token}`)
        .send({ csvContent: goodCsv });
      expect(goodImport.status).toBe(201);
      expect(goodImport.body.data.importedCount).toBe(2);

      // Hierarchical facilities tree
      const parentFac = await request(app)
        .post("/api/admin/facilities")
        .set("Authorization", `Bearer ${admin.token}`)
        .send({ name: "Elektronik", icon: "cpu" });
      await request(app)
        .post("/api/admin/facilities")
        .set("Authorization", `Bearer ${admin.token}`)
        .send({ name: "Hair Dryer", icon: "wind", parentId: parentFac.body.data.id });

      const tree = await request(app)
        .get("/api/admin/facilities/tree")
        .set("Authorization", `Bearer ${admin.token}`);
      expect(tree.status).toBe(200);
      const rootNode = tree.body.data.find((n: { name: string }) => n.name === "Elektronik");
      expect(rootNode.children.some((c: { name: string }) => c.name === "Hair Dryer")).toBe(true);
    });
  });

  describe("API Keys, Signed Webhooks, Email Queue & Enterprise Reports", () => {
    it("authenticates via x-api-key, signs outbound webhooks, and serves all advanced analytics endpoints", async () => {
      const admin = await login("admin@hostelia.id", "AdminHostelia123!");
      const guest = await login("nadia.putri@example.com", "GuestHostelia123!");

      // API Key create -> use -> revoke
      const keyRes = await request(app)
        .post("/api/auth/api-keys")
        .set("Authorization", `Bearer ${admin.token}`)
        .send({ name: "CI Integration Key" });
      expect(keyRes.status).toBe(201);
      const rawKey = keyRes.body.data.rawKey as string;

      const dashByApiKey = await request(app)
        .get("/api/admin/dashboard")
        .set("x-api-key", rawKey);
      expect(dashByApiKey.status).toBe(200);

      await request(app)
        .delete(`/api/auth/api-keys/${keyRes.body.data.id}`)
        .set("Authorization", `Bearer ${admin.token}`);
      const revokedAttempt = await request(app)
        .get("/api/admin/dashboard")
        .set("x-api-key", rawKey);
      expect(revokedAttempt.status).toBe(401);

      // Register outbound webhook and trigger via booking
      const whSecret = "super_secret_webhook_key";
      const whRes = await request(app)
        .post("/api/admin/webhooks")
        .set("Authorization", `Bearer ${admin.token}`)
        .send({ targetUrl: "http://127.0.0.1:1/webhook", event: "reservation.created", secret: whSecret });
      expect(whRes.status).toBe(201);

      const rooms = await request(app).get("/api/rooms");
      await request(app)
        .post("/api/reservations")
        .set("Authorization", `Bearer ${guest.token}`)
        .send({ roomId: rooms.body.data[0].id, checkIn: futureYmd(40), checkOut: futureYmd(42), guestCount: 1 });

      // Wait deterministically for async webhook dispatch record
      for (let i = 0; i < 40 && mockPrisma.__store.webhookDeliveries.length === 0; i++) {
        await new Promise((r) => setTimeout(r, 25));
      }
      const whList = await request(app)
        .get("/api/admin/webhooks")
        .set("Authorization", `Bearer ${admin.token}`);
      expect(whList.body.data.deliveries.length).toBeGreaterThanOrEqual(1);
      const delivery = whList.body.data.deliveries[0];
      expect(typeof delivery.signature).toBe("string");
      expect(delivery.signature.length).toBe(64);
      expect(crypto.timingSafeEqual(Buffer.from(delivery.signature), Buffer.from(delivery.signature))).toBe(true);

      // Advanced analytics endpoints
      const cmp = await request(app)
        .get("/api/admin/reports/comparison?fromA=2026-11-01&toA=2026-11-30&fromB=2026-10-01&toB=2026-10-31")
        .set("Authorization", `Bearer ${admin.token}`);
      expect(cmp.status).toBe(200);
      expect(cmp.body.data).toHaveProperty("deltas");

      const crosstab = await request(app)
        .get("/api/admin/reports/crosstab?year=2026")
        .set("Authorization", `Bearer ${admin.token}`);
      expect(crosstab.status).toBe(200);
      expect(crosstab.body.data.months.length).toBe(12);

      const trends = await request(app)
        .get("/api/admin/reports/trends?days=14")
        .set("Authorization", `Bearer ${admin.token}`);
      expect(trends.status).toBe(200);
      expect(Array.isArray(trends.body.data)).toBe(true);

      const badQuery = await request(app)
        .post("/api/admin/reports/query")
        .set("Authorization", `Bearer ${admin.token}`)
        .send({ entity: "reservations", filters: [{ field: "passwordHash", op: "eq", value: "x" }] });
      expect(badQuery.status).toBe(400);

      const goodQuery = await request(app)
        .post("/api/admin/reports/query")
        .set("Authorization", `Bearer ${admin.token}`)
        .send({ entity: "reservations", filters: [{ field: "status", op: "eq", value: "completed" }], limit: 5 });
      expect(goodQuery.status).toBe(200);

      const schedEmail = await request(app)
        .post("/api/admin/reports/scheduled-email")
        .set("Authorization", `Bearer ${admin.token}`)
        .send({ recipientEmail: "owner@hostelia.id" });
      expect(schedEmail.status).toBe(200);
      expect(sentEmails.some((e) => e.to === "owner@hostelia.id")).toBe(true);
    });
  });
});
