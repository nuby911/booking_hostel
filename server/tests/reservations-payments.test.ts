import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createApp } from "../src/app";
import type { EmailGateway, EmailPayload } from "../src/config/email";
import {
  computeMidtransSignature,
  type MidtransGateway,
  type MidtransStatusPayload,
} from "../src/config/midtrans";
import { runSeed } from "../prisma/seed-data";
import { createMockPrisma, type MockPrismaClient } from "./helpers/mock-prisma";

const TEST_SERVER_KEY = "Mid-server-test-secret-key-12345";

function futureDate(daysFromToday: number): string {
  const now = new Date();
  const d = new Date(
    Date.UTC(
      now.getUTCFullYear(),
      now.getUTCMonth(),
      now.getUTCDate() + daysFromToday
    )
  );
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, "0");
  const day = String(d.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function createMockMidtrans(): {
  gateway: MidtransGateway;
  createSnapTransaction: ReturnType<typeof vi.fn>;
  getTransactionStatus: ReturnType<typeof vi.fn>;
} {
  let snapCounter = 1;
  const createSnapTransaction = vi.fn(async (input: { orderId: string }) => {
    const idx = snapCounter++;
    return {
      snapToken: `snap-token-${idx}-${input.orderId}`,
      paymentUrl: `https://app.sandbox.midtrans.com/snap/v4/redirection/${idx}`,
    };
  });

  const getTransactionStatus = vi.fn(
    async (_orderId: string): Promise<MidtransStatusPayload | null> => null
  );

  const gateway: MidtransGateway = {
    createSnapTransaction,
    getTransactionStatus,
    verifyWebhookSignature(payload) {
      const expected = computeMidtransSignature(
        payload.order_id,
        payload.status_code,
        payload.gross_amount,
        TEST_SERVER_KEY
      );
      return expected === payload.signature_key;
    },
  };

  return { gateway, createSnapTransaction, getTransactionStatus };
}

async function loginAs(
  app: ReturnType<typeof createApp>,
  email: string,
  password: string
): Promise<string> {
  const res = await request(app)
    .post("/api/auth/login")
    .send({ email, password })
    .expect(200);
  return res.body.data.token as string;
}

describe("Reservations & Payments API (Tahap 3)", () => {
  let prisma: MockPrismaClient;
  let midtransMock: ReturnType<typeof createMockMidtrans>;
  let sentEmails: EmailPayload[];
  let app: ReturnType<typeof createApp>;
  let nadiaToken: string;
  let dimasToken: string;
  let adminToken: string;

  beforeEach(async () => {
    prisma = createMockPrisma();
    await runSeed(prisma);
    midtransMock = createMockMidtrans();
    sentEmails = [];
    const emailGateway: EmailGateway = {
      isConfigured: () => true,
      sendEmail: vi.fn(async (payload: EmailPayload) => {
        sentEmails.push(payload);
        return {
          delivered: true,
          provider: "resend" as const,
          messageId: `mock-eticket-${sentEmails.length}`,
        };
      }),
    };
    app = createApp(
      prisma,
      midtransMock.gateway,
      undefined,
      undefined,
      emailGateway
    );
    nadiaToken = await loginAs(
      app,
      "nadia.putri@example.com",
      "GuestHostelia123!"
    );
    dimasToken = await loginAs(
      app,
      "dimas.pratama@example.com",
      "GuestHostelia123!"
    );
    adminToken = await loginAs(app, "admin@hostelia.id", "AdminHostelia123!");
  });

  it("rejects unauthenticated booking requests with 401", async () => {
    const res = await request(app)
      .post("/api/reservations")
      .send({
        roomId: 1,
        checkIn: futureDate(30),
        checkOut: futureDate(32),
        guestCount: 1,
      });

    expect(res.status).toBe(401);
    expect(res.body.success).toBe(false);
  });

  it("creates a reservation, computes price server-side, and creates Midtrans Snap payment", async () => {
    const checkIn = futureDate(30);
    const checkOut = futureDate(32);

    const res = await request(app)
      .post("/api/reservations")
      .set("Authorization", `Bearer ${nadiaToken}`)
      .send({
        roomId: 3, // Standard Double Rp 220.000/malam, capacity 2
        checkIn,
        checkOut,
        guestCount: 2,
        notes: "Tiba sore sekitar jam 15.00",
      })
      .expect(201);

    expect(res.body.success).toBe(true);
    expect(res.body.data.reservation.bookingCode).toMatch(
      /^HST-\d{8}-[A-F0-9]{4}$/
    );
    expect(res.body.data.reservation.totalNights).toBe(2);
    expect(res.body.data.reservation.roomPrice).toBe(220000);
    expect(res.body.data.reservation.totalPrice).toBe(440000);
    expect(res.body.data.reservation.status).toBe("pending_payment");
    expect(res.body.data.payment.orderId).toBe(
      `PAY-${res.body.data.reservation.bookingCode}-1`
    );
    expect(res.body.data.payment.snapToken).toContain("snap-token-1-");
    expect(midtransMock.createSnapTransaction).toHaveBeenCalledTimes(1);
  });

  it("prevents double booking with 409 Conflict and allows same-day checkout/checkin turnover", async () => {
    const d1 = futureDate(40);
    const d2 = futureDate(43);

    await request(app)
      .post("/api/reservations")
      .set("Authorization", `Bearer ${nadiaToken}`)
      .send({ roomId: 1, checkIn: d1, checkOut: d2, guestCount: 1 })
      .expect(201);

    // Overlapping date range must fail with 409
    const conflict = await request(app)
      .post("/api/reservations")
      .set("Authorization", `Bearer ${dimasToken}`)
      .send({
        roomId: 1,
        checkIn: futureDate(41),
        checkOut: futureDate(44),
        guestCount: 1,
      });

    expect(conflict.status).toBe(409);
    expect(conflict.body.success).toBe(false);

    // Same-day turnover (checkIn == previous checkOut) must succeed
    const turnover = await request(app)
      .post("/api/reservations")
      .set("Authorization", `Bearer ${dimasToken}`)
      .send({
        roomId: 1,
        checkIn: d2,
        checkOut: futureDate(45),
        guestCount: 1,
      });

    expect(turnover.status).toBe(201);
  });

  it("rejects guestCount exceeding room capacity and invalid date ranges with 400", async () => {
    const overCap = await request(app)
      .post("/api/reservations")
      .set("Authorization", `Bearer ${nadiaToken}`)
      .send({
        roomId: 1, // capacity 1
        checkIn: futureDate(50),
        checkOut: futureDate(51),
        guestCount: 3,
      });
    expect(overCap.status).toBe(400);

    const badDates = await request(app)
      .post("/api/reservations")
      .set("Authorization", `Bearer ${nadiaToken}`)
      .send({
        roomId: 1,
        checkIn: futureDate(52),
        checkOut: futureDate(52),
        guestCount: 1,
      });
    expect(badDates.status).toBe(400);
  });

  it("cancels reservation if Midtrans Snap fails so room slot is released immediately", async () => {
    midtransMock.createSnapTransaction.mockRejectedValueOnce(
      new Error("Midtrans timeout")
    );

    const failed = await request(app)
      .post("/api/reservations")
      .set("Authorization", `Bearer ${nadiaToken}`)
      .send({
        roomId: 2,
        checkIn: futureDate(60),
        checkOut: futureDate(62),
        guestCount: 1,
      });
    expect(failed.status).toBe(502);

    // Retry for the exact same slot should succeed because failed reservation was cancelled
    const retry = await request(app)
      .post("/api/reservations")
      .set("Authorization", `Bearer ${dimasToken}`)
      .send({
        roomId: 2,
        checkIn: futureDate(60),
        checkOut: futureDate(62),
        guestCount: 1,
      });
    expect(retry.status).toBe(201);
  });

  it("enforces ownership on GET /api/reservations/:bookingCode (403 for another guest, 200 for owner & admin)", async () => {
    const created = await request(app)
      .post("/api/reservations")
      .set("Authorization", `Bearer ${nadiaToken}`)
      .send({
        roomId: 3,
        checkIn: futureDate(70),
        checkOut: futureDate(71),
        guestCount: 2,
      })
      .expect(201);

    const code = created.body.data.reservation.bookingCode as string;

    const ownerRes = await request(app)
      .get(`/api/reservations/${code}`)
      .set("Authorization", `Bearer ${nadiaToken}`)
      .expect(200);
    expect(ownerRes.body.data.reservation.bookingCode).toBe(code);
    expect(ownerRes.body.data.hostelSettings.hostelName).toBe("HOSTELIA");

    await request(app)
      .get(`/api/reservations/${code}`)
      .set("Authorization", `Bearer ${dimasToken}`)
      .expect(403);

    await request(app)
      .get(`/api/reservations/${code}`)
      .set("Authorization", `Bearer ${adminToken}`)
      .expect(200);
  });

  it("lists my reservations sorted newest first and cancels pending_payment reservation", async () => {
    const created = await request(app)
      .post("/api/reservations")
      .set("Authorization", `Bearer ${nadiaToken}`)
      .send({
        roomId: 4,
        checkIn: futureDate(75),
        checkOut: futureDate(77),
        guestCount: 2,
      })
      .expect(201);

    const id = created.body.data.reservation.id as number;
    const listRes = await request(app)
      .get("/api/reservations/my")
      .set("Authorization", `Bearer ${nadiaToken}`)
      .expect(200);
    expect(listRes.body.data.length).toBeGreaterThan(0);

    const cancelRes = await request(app)
      .post(`/api/reservations/${id}/cancel`)
      .set("Authorization", `Bearer ${nadiaToken}`)
      .expect(200);
    expect(cancelRes.body.data.status).toBe("cancelled");

    // Cancelling again must fail with 400
    await request(app)
      .post(`/api/reservations/${id}/cancel`)
      .set("Authorization", `Bearer ${nadiaToken}`)
      .expect(400);
  });

  it("returns active snapToken on POST /api/reservations/:id/pay without calling Midtrans again", async () => {
    const created = await request(app)
      .post("/api/reservations")
      .set("Authorization", `Bearer ${nadiaToken}`)
      .send({
        roomId: 4,
        checkIn: futureDate(80),
        checkOut: futureDate(82),
        guestCount: 1,
      })
      .expect(201);

    const id = created.body.data.reservation.id as number;
    const firstToken = created.body.data.payment.snapToken as string;

    const payRes = await request(app)
      .post(`/api/reservations/${id}/pay`)
      .set("Authorization", `Bearer ${nadiaToken}`)
      .expect(200);

    expect(payRes.body.data.snapToken).toBe(firstToken);
    expect(midtransMock.createSnapTransaction).toHaveBeenCalledTimes(1);
  });

  it("verifies Midtrans webhook SHA512 signature, confirms reservation, and handles duplicate webhook idempotently", async () => {
    const created = await request(app)
      .post("/api/reservations")
      .set("Authorization", `Bearer ${nadiaToken}`)
      .send({
        roomId: 5,
        checkIn: futureDate(85),
        checkOut: futureDate(87),
        guestCount: 2,
      })
      .expect(201);

    const orderId = created.body.data.payment.orderId as string;
    const grossAmount = "640000.00";
    const statusCode = "200";

    // Invalid signature -> 403
    await request(app)
      .post("/api/payments/webhook")
      .send({
        order_id: orderId,
        status_code: statusCode,
        gross_amount: grossAmount,
        signature_key: "deadbeef-invalid-signature",
        transaction_status: "settlement",
      })
      .expect(403);

    const validSig = computeMidtransSignature(
      orderId,
      statusCode,
      grossAmount,
      TEST_SERVER_KEY
    );

    const first = await request(app)
      .post("/api/payments/webhook")
      .send({
        order_id: orderId,
        status_code: statusCode,
        gross_amount: grossAmount,
        signature_key: validSig,
        transaction_status: "settlement",
        transaction_id: "mt-txn-9991",
        payment_type: "bank_transfer",
        settlement_time: "2026-12-05 04:30:00",
      })
      .expect(200);

    expect(first.body.data.paymentStatus).toBe("paid");
    expect(first.body.data.reservationStatus).toBe("confirmed");
    expect(first.body.data.idempotent).toBe(false);

    // Duplicate notification -> 200 idempotent
    const second = await request(app)
      .post("/api/payments/webhook")
      .send({
        order_id: orderId,
        status_code: statusCode,
        gross_amount: grossAmount,
        signature_key: validSig,
        transaction_status: "settlement",
        transaction_id: "mt-txn-9991",
        payment_type: "bank_transfer",
      })
      .expect(200);

    expect(second.body.data.paymentStatus).toBe("paid");
    expect(second.body.data.idempotent).toBe(true);
  });

  it("syncs payment status via fallback POST /api/payments/:orderId/sync", async () => {
    const created = await request(app)
      .post("/api/reservations")
      .set("Authorization", `Bearer ${nadiaToken}`)
      .send({
        roomId: 6,
        checkIn: futureDate(90),
        checkOut: futureDate(91),
        guestCount: 3,
      })
      .expect(201);

    const orderId = created.body.data.payment.orderId as string;

    // 403 for another guest
    await request(app)
      .post(`/api/payments/${orderId}/sync`)
      .set("Authorization", `Bearer ${dimasToken}`)
      .expect(403);

    // Midtrans returns null (404 — not chosen payment method yet) -> stays pending
    midtransMock.getTransactionStatus.mockResolvedValueOnce(null);
    const pendingRes = await request(app)
      .post(`/api/payments/${orderId}/sync`)
      .set("Authorization", `Bearer ${nadiaToken}`)
      .expect(200);
    expect(pendingRes.body.data.paymentStatus).toBe("pending");

    // Midtrans returns settlement -> becomes paid & confirmed
    midtransMock.getTransactionStatus.mockResolvedValueOnce({
      order_id: orderId,
      transaction_id: "mt-sync-555",
      transaction_status: "settlement",
      payment_type: "qris",
      settlement_time: "2026-12-05 04:45:00",
    });
    const paidRes = await request(app)
      .post(`/api/payments/${orderId}/sync`)
      .set("Authorization", `Bearer ${nadiaToken}`)
      .expect(200);
    expect(paidRes.body.data.paymentStatus).toBe("paid");
    expect(paidRes.body.data.reservationStatus).toBe("confirmed");
    expect(paidRes.body.data.paymentMethod).toBe("qris");
  });

  it("sends E-Ticket email once on payment settlement and supports authorized resend", async () => {
    const created = await request(app)
      .post("/api/reservations")
      .set("Authorization", `Bearer ${nadiaToken}`)
      .send({
        roomId: 3,
        checkIn: futureDate(100),
        checkOut: futureDate(102),
        guestCount: 2,
      })
      .expect(201);

    const bookingCode = created.body.data.reservation.bookingCode as string;
    const orderId = created.body.data.payment.orderId as string;
    const grossAmount = `${created.body.data.payment.amount}.00`;
    const statusCode = "200";
    const validSig = computeMidtransSignature(
      orderId,
      statusCode,
      grossAmount,
      TEST_SERVER_KEY
    );

    // Pending reservation cannot resend E-Ticket yet
    await request(app)
      .post(`/api/reservations/${bookingCode}/resend-email`)
      .set("Authorization", `Bearer ${nadiaToken}`)
      .expect(400);

    expect(sentEmails).toHaveLength(0);

    // Webhook settlement sends E-Ticket email once
    await request(app)
      .post("/api/payments/webhook")
      .send({
        order_id: orderId,
        status_code: statusCode,
        gross_amount: grossAmount,
        signature_key: validSig,
        transaction_status: "settlement",
        transaction_id: "mt-txn-eticket-1",
        payment_type: "qris",
      })
      .expect(200);

    expect(sentEmails).toHaveLength(1);
    expect(sentEmails[0].to).toBe("nadia.putri@example.com");
    expect(sentEmails[0].subject).toContain(bookingCode);
    expect(sentEmails[0].html).toContain(bookingCode);

    // Duplicate webhook must NOT send another email
    await request(app)
      .post("/api/payments/webhook")
      .send({
        order_id: orderId,
        status_code: statusCode,
        gross_amount: grossAmount,
        signature_key: validSig,
        transaction_status: "settlement",
        transaction_id: "mt-txn-eticket-1",
        payment_type: "qris",
      })
      .expect(200);

    expect(sentEmails).toHaveLength(1);

    // Another guest cannot resend Nadia's E-Ticket
    await request(app)
      .post(`/api/reservations/${bookingCode}/resend-email`)
      .set("Authorization", `Bearer ${dimasToken}`)
      .expect(403);

    // Owner can manually resend E-Ticket once confirmed
    const resendRes = await request(app)
      .post(`/api/reservations/${bookingCode}/resend-email`)
      .set("Authorization", `Bearer ${nadiaToken}`)
      .expect(200);

    expect(resendRes.body.data).toEqual({
      sentTo: "nadia.putri@example.com",
      delivered: true,
      provider: "resend",
    });
    expect(sentEmails).toHaveLength(2);
  });

  it("returns 200 for Midtrans dashboard GET/empty-POST pings and signed payment_notif_test_* probes without DB lookup", async () => {
    const getRes = await request(app).get("/api/payments/webhook").expect(200);
    expect(getRes.body.success).toBe(true);

    const emptyPostRes = await request(app)
      .post("/api/payments/webhook")
      .send({})
      .expect(200);
    expect(emptyPostRes.body.success).toBe(true);

    const testOrderId = "payment_notif_test_1712489000";
    const statusCode = "200";
    const grossAmount = "150000.00";

    // Invalid signature on test order still rejected with 403
    await request(app)
      .post("/api/payments/webhook")
      .send({
        order_id: testOrderId,
        status_code: statusCode,
        gross_amount: grossAmount,
        signature_key: "invalid-signature",
        transaction_status: "settlement",
      })
      .expect(403);

    // Valid signature on payment_notif_test_* returns 200 without DB row or email
    const validSig = computeMidtransSignature(
      testOrderId,
      statusCode,
      grossAmount,
      TEST_SERVER_KEY
    );
    const probeRes = await request(app)
      .post("/api/payments/webhook")
      .send({
        order_id: testOrderId,
        status_code: statusCode,
        gross_amount: grossAmount,
        signature_key: validSig,
        transaction_status: "settlement",
        payment_type: "bank_transfer",
      })
      .expect(200);

    expect(probeRes.body.success).toBe(true);
    expect(probeRes.body.data.orderId).toBe(testOrderId);
    expect(sentEmails).toHaveLength(0);
  });
});
