import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createApp } from "../src/app";
import type { StorageGateway } from "../src/config/supabase";
import { runSeed } from "../prisma/seed-data";
import { createMockPrisma, type MockPrismaClient } from "./helpers/mock-prisma";

// Valid minimal PNG header + signature bytes
const FAKE_PNG_BUFFER = Buffer.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d,
  0x49, 0x48, 0x44, 0x52, 0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01,
]);

function createMockStorage() {
  let counter = 1;
  const uploadRoomImage = vi.fn(async (input: { roomId: number }) => {
    const id = counter++;
    const storagePath = `rooms/${input.roomId}/mock-${id}.png`;
    return {
      storagePath,
      imageUrl: `https://example.supabase.co/storage/v1/object/public/room-images/${storagePath}`,
    };
  });
  const deleteRoomImage = vi.fn(async (_storagePath: string) => {});

  const gateway: StorageGateway = { uploadRoomImage, deleteRoomImage };
  return { gateway, uploadRoomImage, deleteRoomImage };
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

describe("Admin Panel API (Tahap 4A)", () => {
  let prisma: MockPrismaClient;
  let storageMock: ReturnType<typeof createMockStorage>;
  let app: ReturnType<typeof createApp>;
  let adminToken: string;
  let guestToken: string;

  beforeEach(async () => {
    prisma = createMockPrisma();
    await runSeed(prisma);
    storageMock = createMockStorage();
    app = createApp(prisma, undefined, storageMock.gateway);
    adminToken = await loginAs(app, "admin@hostelia.id", "AdminHostelia123!");
    guestToken = await loginAs(
      app,
      "nadia.putri@example.com",
      "GuestHostelia123!"
    );
  });

  it("blocks unauthenticated (401) and non-admin guest (403) access", async () => {
    await request(app).get("/api/admin/dashboard").expect(401);
    await request(app)
      .get("/api/admin/dashboard")
      .set("Authorization", `Bearer ${guestToken}`)
      .expect(403);
    await request(app)
      .post("/api/admin/facilities")
      .set("Authorization", `Bearer ${guestToken}`)
      .send({ name: "Kulkas", icon: "box" })
      .expect(403);
  });

  it("returns dashboard KPI, 6-month revenue chart, and recent reservations", async () => {
    const res = await request(app)
      .get("/api/admin/dashboard")
      .set("Authorization", `Bearer ${adminToken}`)
      .expect(200);

    expect(res.body.success).toBe(true);
    expect(res.body.data.kpi.totalRooms).toBe(6);
    expect(res.body.data.revenueChart).toHaveLength(6);
    expect(res.body.data.recentReservations).toHaveLength(5);
  });

  it("supports full room CRUD and blocks deleting room with reservations (409)", async () => {
    // Seeded room 1 has reservations -> delete must return 409
    await request(app)
      .delete("/api/admin/rooms/1")
      .set("Authorization", `Bearer ${adminToken}`)
      .expect(409);

    // Create new room
    const created = await request(app)
      .post("/api/admin/rooms")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        roomNumber: "401",
        name: "Executive Suite",
        description: "Kamar privat luas",
        capacity: 2,
        pricePerNight: 550000,
        status: "active",
        facilityIds: [1, 2],
      })
      .expect(201);

    const newRoomId = created.body.data.id as number;
    expect(created.body.data.roomNumber).toBe("401");
    expect(created.body.data.facilities).toHaveLength(2);

    // Duplicate roomNumber -> 409
    await request(app)
      .post("/api/admin/rooms")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        roomNumber: "401",
        name: "Dup Room",
        capacity: 1,
        pricePerNight: 200000,
      })
      .expect(409);

    // Update room
    const updated = await request(app)
      .patch(`/api/admin/rooms/${newRoomId}`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ status: "maintenance", pricePerNight: 575000, facilityIds: [1] })
      .expect(200);
    expect(updated.body.data.status).toBe("maintenance");
    expect(updated.body.data.pricePerNight).toBe(575000);
    expect(updated.body.data.facilities).toHaveLength(1);

    // Delete brand new room (no reservations) -> 200
    await request(app)
      .delete(`/api/admin/rooms/${newRoomId}`)
      .set("Authorization", `Bearer ${adminToken}`)
      .expect(200);
  });

  it("uploads, promotes primary, rejects invalid bytes, and deletes room images", async () => {
    // Reject non-image magic bytes
    await request(app)
      .post("/api/admin/rooms/1/images")
      .set("Authorization", `Bearer ${adminToken}`)
      .attach("image", Buffer.from("not-an-image"), {
        filename: "fake.png",
        contentType: "image/png",
      })
      .expect(400);

    // Upload valid PNG
    const uploaded = await request(app)
      .post("/api/admin/rooms/1/images")
      .set("Authorization", `Bearer ${adminToken}`)
      .field("isPrimary", "false")
      .attach("image", FAKE_PNG_BUFFER, {
        filename: "room-101.png",
        contentType: "image/png",
      })
      .expect(201);

    const imageId = uploaded.body.data.id as number;
    expect(storageMock.uploadRoomImage).toHaveBeenCalledTimes(1);
    expect(uploaded.body.data.storagePath).toContain("rooms/1/");

    // Set as primary
    const promoted = await request(app)
      .patch(`/api/admin/rooms/1/images/${imageId}/primary`)
      .set("Authorization", `Bearer ${adminToken}`)
      .expect(200);
    expect(promoted.body.data.primaryImage).toBe(uploaded.body.data.imageUrl);

    // Delete image -> calls Supabase deleteRoomImage
    await request(app)
      .delete(`/api/admin/rooms/1/images/${imageId}`)
      .set("Authorization", `Bearer ${adminToken}`)
      .expect(200);
    expect(storageMock.deleteRoomImage).toHaveBeenCalledWith(
      uploaded.body.data.storagePath
    );
  });

  it("supports facilities CRUD", async () => {
    const created = await request(app)
      .post("/api/admin/facilities")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ name: "Dispenser", icon: "droplets" })
      .expect(201);
    const id = created.body.data.id as number;

    await request(app)
      .patch(`/api/admin/facilities/${id}`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ name: "Ketel Listrik" })
      .expect(200);

    await request(app)
      .delete(`/api/admin/facilities/${id}`)
      .set("Authorization", `Bearer ${adminToken}`)
      .expect(200);
  });

  it("filters reservations and processes check-in -> check-out lifecycle", async () => {
    const listRes = await request(app)
      .get("/api/admin/reservations?status=confirmed")
      .set("Authorization", `Bearer ${adminToken}`)
      .expect(200);

    expect(listRes.body.data.length).toBeGreaterThan(0);
    const confirmedId = listRes.body.data[0].id as number;

    // Check-out before check-in -> 400
    await request(app)
      .patch(`/api/admin/reservations/${confirmedId}/checkout`)
      .set("Authorization", `Bearer ${adminToken}`)
      .expect(400);

    // Check-in with KTP
    const ci = await request(app)
      .patch(`/api/admin/reservations/${confirmedId}/checkin`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ identityNumber: "3273011205980001" })
      .expect(200);
    expect(ci.body.data.status).toBe("checked_in");
    expect(ci.body.data.identityNumber).toBe("3273011205980001");

    // Check-out
    const co = await request(app)
      .patch(`/api/admin/reservations/${confirmedId}/checkout`)
      .set("Authorization", `Bearer ${adminToken}`)
      .expect(200);
    expect(co.body.data.status).toBe("completed");
  });

  it("lists payments, manages FAQs, updates settings, and generates date-filtered reports", async () => {
    const payRes = await request(app)
      .get("/api/admin/payments")
      .set("Authorization", `Bearer ${adminToken}`)
      .expect(200);
    expect(payRes.body.data.length).toBe(9);

    // FAQ CRUD
    const faq = await request(app)
      .post("/api/admin/faqs")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        category: "Fasilitas",
        question: "Apakah tersedia laundry?",
        answer: "Ya, tersedia layanan laundry harian berbayar.",
        isActive: true,
        sortOrder: 9,
      })
      .expect(201);

    await request(app)
      .patch(`/api/admin/faqs/${faq.body.data.id}`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ isActive: false })
      .expect(200);

    await request(app)
      .delete(`/api/admin/faqs/${faq.body.data.id}`)
      .set("Authorization", `Bearer ${adminToken}`)
      .expect(200);

    // Settings
    const settingsRes = await request(app)
      .patch("/api/admin/settings")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        hostelName: "HOSTELIA Bandung",
        address: "Jl. Diponegoro No. 48, Bandung",
        phone: "022-87654321",
        email: "halo@hostelia.id",
        checkinTime: "14:00",
        checkoutTime: "12:00",
        policies: "Dilarang merokok di dalam kamar.",
      })
      .expect(200);
    expect(settingsRes.body.data.hostelName).toBe("HOSTELIA Bandung");

    // Reports
    const reportRes = await request(app)
      .get("/api/admin/reports?from=2025-01-01&to=2027-12-31")
      .set("Authorization", `Bearer ${adminToken}`)
      .expect(200);
    expect(reportRes.body.data.summary.totalRevenue).toBeGreaterThan(0);
    expect(reportRes.body.data.transactions.length).toBeGreaterThan(0);
  });
});
