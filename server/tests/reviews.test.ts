import bcrypt from "bcryptjs";
import request from "supertest";
import { beforeEach, describe, expect, it } from "vitest";
import { runSeed } from "../prisma/seed-data";
import { createApp } from "../src/app";
import { createMockPrisma, type MockPrismaClient } from "./helpers/mock-prisma";

const fastHash = (plain: string) => bcrypt.hash(plain, 4);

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

describe("Room Reviews & Admin Moderation API", () => {
  let prisma: MockPrismaClient;
  let app: ReturnType<typeof createApp>;
  let nadiaToken: string;
  let dimasToken: string;
  let adminToken: string;

  beforeEach(async () => {
    prisma = createMockPrisma();
    await runSeed(prisma, fastHash, new Date("2026-12-04T12:00:00.000Z"));
    app = createApp(prisma);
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

  it("GET /api/reviews/room/:id returns seeded visible reviews, rating summary, and 404 on unknown room", async () => {
    const room101 = prisma.__store.rooms.find((r) => r.roomNumber === "101")!;
    const res = await request(app)
      .get(`/api/reviews/room/${room101.id}`)
      .expect(200);

    expect(res.body.data.roomId).toBe(room101.id);
    expect(res.body.data.reviewCount).toBe(1);
    expect(res.body.data.averageRating).toBe(5);
    expect(res.body.data.reviews).toHaveLength(1);
    expect(res.body.data.reviews[0]).toMatchObject({
      rating: 5,
      guestName: "Nadia Putri",
    });
    // Must not expose email or private fields
    expect(res.body.data.reviews[0].email).toBeUndefined();

    await request(app).get("/api/reviews/room/99999").expect(404);
  });

  it("POST /api/reviews allows verified owner on completed reservation once, updates room & my-reservations, and blocks invalid cases", async () => {
    // Unauthenticated -> 401
    await request(app)
      .post("/api/reviews")
      .send({ reservationId: 3, rating: 5 })
      .expect(401);

    const nadiaCompletedUnreviewed = prisma.__store.reservations.find(
      (r) => r.bookingCode === "HST-20261018-C301"
    )!;
    const nadiaCancelled = prisma.__store.reservations.find(
      (r) => r.bookingCode === "HST-20261115-E102"
    )!;

    // Invalid rating -> 400
    await request(app)
      .post("/api/reviews")
      .set("Authorization", `Bearer ${nadiaToken}`)
      .send({ reservationId: nadiaCompletedUnreviewed.id, rating: 6 })
      .expect(400);

    // Non-completed reservation -> 400
    await request(app)
      .post("/api/reviews")
      .set("Authorization", `Bearer ${nadiaToken}`)
      .send({ reservationId: nadiaCancelled.id, rating: 4 })
      .expect(400);

    // Another guest cannot review Nadia's reservation -> 403
    await request(app)
      .post("/api/reviews")
      .set("Authorization", `Bearer ${dimasToken}`)
      .send({ reservationId: nadiaCompletedUnreviewed.id, rating: 5 })
      .expect(403);

    // Valid verified review -> 201
    const created = await request(app)
      .post("/api/reviews")
      .set("Authorization", `Bearer ${nadiaToken}`)
      .send({
        reservationId: nadiaCompletedUnreviewed.id,
        rating: 4,
        comment: "Balkonnya sangat nyaman di pagi hari.",
      })
      .expect(201);

    expect(created.body.data).toMatchObject({
      reservationId: nadiaCompletedUnreviewed.id,
      roomId: nadiaCompletedUnreviewed.roomId,
      rating: 4,
      comment: "Balkonnya sangat nyaman di pagi hari.",
    });

    // Duplicate review on same reservation -> 409
    await request(app)
      .post("/api/reviews")
      .set("Authorization", `Bearer ${nadiaToken}`)
      .send({ reservationId: nadiaCompletedUnreviewed.id, rating: 5 })
      .expect(409);

    // Room detail reflects updated averageRating & reviewCount
    const roomRes = await request(app)
      .get(`/api/rooms/${nadiaCompletedUnreviewed.roomId}`)
      .expect(200);
    expect(roomRes.body.data.reviewCount).toBe(1);
    expect(roomRes.body.data.averageRating).toBe(4);

    // GET /api/reservations/my attaches review summary
    const myRes = await request(app)
      .get("/api/reservations/my")
      .set("Authorization", `Bearer ${nadiaToken}`)
      .expect(200);
    const matched = (
      myRes.body.data as Array<{
        bookingCode: string;
        review: { rating: number } | null;
      }>
    ).find((item) => item.bookingCode === "HST-20261018-C301");
    expect(matched?.review?.rating).toBe(4);
  });

  it("Admin moderation can list, hide/show (affecting public ratings), and delete reviews; guests get 403", async () => {
    await request(app)
      .get("/api/admin/reviews")
      .set("Authorization", `Bearer ${nadiaToken}`)
      .expect(403);

    const listRes = await request(app)
      .get("/api/admin/reviews")
      .set("Authorization", `Bearer ${adminToken}`)
      .expect(200);
    expect(listRes.body.data).toHaveLength(3);

    const target = listRes.body.data[0] as {
      id: number;
      room: { id: number };
    };

    // Hide review
    await request(app)
      .patch(`/api/admin/reviews/${target.id}/visibility`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ isVisible: false })
      .expect(200);

    // Hidden review excluded from public endpoint
    const publicAfterHide = await request(app)
      .get(`/api/reviews/room/${target.room.id}`)
      .expect(200);
    expect(publicAfterHide.body.data.reviewCount).toBe(0);
    expect(publicAfterHide.body.data.averageRating).toBeNull();

    // Restore visibility
    await request(app)
      .patch(`/api/admin/reviews/${target.id}/visibility`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ isVisible: true })
      .expect(200);

    const publicAfterRestore = await request(app)
      .get(`/api/reviews/room/${target.room.id}`)
      .expect(200);
    expect(publicAfterRestore.body.data.reviewCount).toBe(1);

    // Delete review
    await request(app)
      .delete(`/api/admin/reviews/${target.id}`)
      .set("Authorization", `Bearer ${adminToken}`)
      .expect(200);

    const afterDelete = await request(app)
      .get("/api/admin/reviews")
      .set("Authorization", `Bearer ${adminToken}`)
      .expect(200);
    expect(afterDelete.body.data).toHaveLength(2);
  });
});
