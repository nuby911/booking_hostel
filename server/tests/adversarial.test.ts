import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import request from "supertest";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { runSeed } from "../prisma/seed-data";
import { createApp } from "../src/app";
import { env, parseEnv } from "../src/config/env";
import { parseUtcDate } from "../src/utils/date";
import { createMockPrisma, type MockPrismaClient } from "./helpers/mock-prisma";

const fastHash = (plain: string) => bcrypt.hash(plain, 4);

describe("Gate 2 Adversarial & Boundary Regression Probes", () => {
  let mockPrisma: MockPrismaClient;
  let app: ReturnType<typeof createApp>;
  let room201Id: number;
  let guestUserId: number;

  beforeEach(async () => {
    mockPrisma = createMockPrisma();
    await runSeed(mockPrisma, fastHash, new Date("2026-12-04T12:00:00.000Z"));
    room201Id = mockPrisma.__store.rooms.find((r) => r.roomNumber === "201")!.id;
    guestUserId = mockPrisma.__store.users.find(
      (u) => u.email === "nadia.putri@example.com"
    )!.id;
    app = createApp(mockPrisma);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  describe("Date boundary & availability probes", () => {
    it("accepts leap-year 2024-02-29 (200) and rejects non-leap 2026-02-29 (400)", async () => {
      const leapRooms = await request(app).get(
        "/api/rooms?checkIn=2024-02-29&checkOut=2024-03-01"
      );
      expect(leapRooms.status).toBe(200);

      const leapAvail = await request(app).get(
        `/api/rooms/${room201Id}/availability?checkIn=2024-02-29&checkOut=2024-03-01`
      );
      expect(leapAvail.status).toBe(200);
      expect(leapAvail.body.data.totalNights).toBe(1);

      const nonLeapRooms = await request(app).get(
        "/api/rooms?checkIn=2026-02-29&checkOut=2026-03-01"
      );
      expect(nonLeapRooms.status).toBe(400);

      const nonLeapAvail = await request(app).get(
        `/api/rooms/${room201Id}/availability?checkIn=2026-02-29&checkOut=2026-03-01`
      );
      expect(nonLeapAvail.status).toBe(400);
    });

    it("rejects checkOut === checkIn (400) on both rooms list and availability", async () => {
      const listRes = await request(app).get(
        "/api/rooms?checkIn=2026-06-10&checkOut=2026-06-10"
      );
      expect(listRes.status).toBe(400);

      const availRes = await request(app).get(
        `/api/rooms/${room201Id}/availability?checkIn=2026-06-10&checkOut=2026-06-10`
      );
      expect(availRes.status).toBe(400);
    });

    it("handles same-day turnover (10-12 vs 12-14 not blocking; 12-14 vs 13-15 blocking)", async () => {
      await mockPrisma.reservation.create({
        data: {
          bookingCode: "HST-ADV-1012",
          userId: guestUserId,
          roomId: room201Id,
          checkIn: parseUtcDate("2026-06-10"),
          checkOut: parseUtcDate("2026-06-12"),
          guestCount: 2,
          totalNights: 2,
          roomPrice: 220000 as unknown as number,
          totalPrice: 440000 as unknown as number,
          status: "confirmed",
          identityNumber: null,
          notes: null,
          expiresAt: new Date("2026-06-09T00:00:00.000Z"),
          checkedInAt: null,
          checkedOutAt: null,
        },
      });

      const turnoverOk = await request(app).get(
        `/api/rooms/${room201Id}/availability?checkIn=2026-06-12&checkOut=2026-06-14`
      );
      expect(turnoverOk.status).toBe(200);
      expect(turnoverOk.body.data.available).toBe(true);

      await mockPrisma.reservation.create({
        data: {
          bookingCode: "HST-ADV-1214",
          userId: guestUserId,
          roomId: room201Id,
          checkIn: parseUtcDate("2026-06-12"),
          checkOut: parseUtcDate("2026-06-14"),
          guestCount: 2,
          totalNights: 2,
          roomPrice: 220000 as unknown as number,
          totalPrice: 440000 as unknown as number,
          status: "confirmed",
          identityNumber: null,
          notes: null,
          expiresAt: new Date("2026-06-11T00:00:00.000Z"),
          checkedInAt: null,
          checkedOutAt: null,
        },
      });

      const overlapBlock = await request(app).get(
        `/api/rooms/${room201Id}/availability?checkIn=2026-06-13&checkOut=2026-06-15`
      );
      expect(overlapBlock.status).toBe(200);
      expect(overlapBlock.body.data.available).toBe(false);
    });

    it("enforces exact millisecond boundary for pending_payment expiry (expiresAt <= now vs > now)", async () => {
      const fixedNow = new Date("2026-07-10T12:00:00.000Z");

      await mockPrisma.reservation.create({
        data: {
          bookingCode: "HST-ADV-EXP-EXACT",
          userId: guestUserId,
          roomId: room201Id,
          checkIn: parseUtcDate("2026-07-15"),
          checkOut: parseUtcDate("2026-07-17"),
          guestCount: 2,
          totalNights: 2,
          roomPrice: 220000 as unknown as number,
          totalPrice: 440000 as unknown as number,
          status: "pending_payment",
          identityNumber: null,
          notes: null,
          expiresAt: new Date(fixedNow.getTime()),
          checkedInAt: null,
          checkedOutAt: null,
        },
      });

      await mockPrisma.reservation.create({
        data: {
          bookingCode: "HST-ADV-EXP-PLUS1",
          userId: guestUserId,
          roomId: room201Id,
          checkIn: parseUtcDate("2026-07-20"),
          checkOut: parseUtcDate("2026-07-22"),
          guestCount: 2,
          totalNights: 2,
          roomPrice: 220000 as unknown as number,
          totalPrice: 440000 as unknown as number,
          status: "pending_payment",
          identityNumber: null,
          notes: null,
          expiresAt: new Date(fixedNow.getTime() + 1),
          checkedInAt: null,
          checkedOutAt: null,
        },
      });

      vi.useFakeTimers();
      vi.setSystemTime(fixedNow);

      const exactRes = await request(app).get(
        `/api/rooms/${room201Id}/availability?checkIn=2026-07-15&checkOut=2026-07-17`
      );
      expect(exactRes.status).toBe(200);
      expect(exactRes.body.data.available).toBe(true);

      const plus1Res = await request(app).get(
        `/api/rooms/${room201Id}/availability?checkIn=2026-07-20&checkOut=2026-07-22`
      );
      expect(plus1Res.status).toBe(200);
      expect(plus1Res.body.data.available).toBe(false);
    });
  });

  describe("Query param edge cases (GET /api/rooms)", () => {
    it("handles ?facilities=1,1,2, ?facilities=0, ?minPrice=0&maxPrice=0, ?guests=100, all blank params, and ?sort=hack", async () => {
      const dupFac = await request(app).get("/api/rooms?facilities=1,1,2");
      expect(dupFac.status).toBe(200);
      expect(dupFac.body.data).toHaveLength(6);

      const zeroFac = await request(app).get("/api/rooms?facilities=0");
      expect(zeroFac.status).toBe(400);

      const trailingCommaFac = await request(app).get("/api/rooms?facilities=1,");
      expect(trailingCommaFac.status).toBe(400);

      const zeroPrice = await request(app).get(
        "/api/rooms?minPrice=0&maxPrice=0"
      );
      expect(zeroPrice.status).toBe(200);
      expect(zeroPrice.body.data).toEqual([]);

      const manyGuests = await request(app).get("/api/rooms?guests=100");
      expect(manyGuests.status).toBe(200);
      expect(manyGuests.body.data).toEqual([]);

      const allBlank = await request(app).get(
        "/api/rooms?checkIn=&checkOut=&facilities=&guests=&maxPrice=&minPrice=&sort="
      );
      expect(allBlank.status).toBe(200);
      expect(allBlank.body.data).toHaveLength(6);

      const hackSort = await request(app).get("/api/rooms?sort=hack");
      expect(hackSort.status).toBe(400);

      const dupGuests = await request(app).get("/api/rooms?guests=2&guests=3");
      expect(dupGuests.status).toBe(400);
    });
  });

  describe("Auth, security & env bootstrapping probes", () => {
    it("rejects malformed Bearer/Basic headers, tampered JWT, alg=none JWT, and deleted user JWT with 401", async () => {
      const emptyBearer = await request(app)
        .get("/api/auth/me")
        .set("Authorization", "Bearer ");
      expect(emptyBearer.status).toBe(401);

      const basicAuth = await request(app)
        .get("/api/auth/me")
        .set("Authorization", "Basic abc");
      expect(basicAuth.status).toBe(401);

      const loginRes = await request(app).post("/api/auth/login").send({
        email: "nadia.putri@example.com",
        password: "GuestHostelia123!",
      });
      expect(loginRes.status).toBe(200);
      const token = loginRes.body.data.token as string;
      expect(loginRes.body.data.user).not.toHaveProperty("passwordHash");

      const parts = token.split(".");
      const tamperedSig =
        parts[2].slice(0, -1) + (parts[2].endsWith("a") ? "b" : "a");
      const tamperedRes = await request(app)
        .get("/api/auth/me")
        .set("Authorization", `Bearer ${parts[0]}.${parts[1]}.${tamperedSig}`);
      expect(tamperedRes.status).toBe(401);

      const noneHeader = Buffer.from(
        JSON.stringify({ alg: "none", typ: "JWT" })
      ).toString("base64url");
      const nonePayload = Buffer.from(
        JSON.stringify({
          sub: guestUserId,
          email: "nadia.putri@example.com",
          role: "admin",
        })
      ).toString("base64url");
      const noneRes = await request(app)
        .get("/api/auth/me")
        .set("Authorization", `Bearer ${noneHeader}.${nonePayload}.`);
      expect(noneRes.status).toBe(401);

      // Delete user after JWT issued -> 401
      const idx = mockPrisma.__store.users.findIndex(
        (u) => u.id === guestUserId
      );
      mockPrisma.__store.users.splice(idx, 1);
      const deletedRes = await request(app)
        .get("/api/auth/me")
        .set("Authorization", `Bearer ${token}`);
      expect(deletedRes.status).toBe(401);
    });

    it("prevents role/email/passwordHash tampering and handles SQL/NoSQL/XSS strings safely without passwordHash leak", async () => {
      const regRes = await request(app).post("/api/auth/register").send({
        name: "'; DROP TABLE users; --",
        email: "adversarial.user@example.com",
        phone: "<script>alert(1)</script>",
        password: "Password123!",
        role: "admin",
      });
      expect(regRes.status).toBe(201);
      expect(regRes.body.data.user.role).toBe("guest");
      expect(regRes.body.data.user).not.toHaveProperty("passwordHash");

      const nosqlRes = await request(app).post("/api/auth/register").send({
        name: { $gt: "" },
        email: { $ne: "" },
        password: { $gt: "" },
      });
      expect(nosqlRes.status).toBe(400);

      const token = regRes.body.data.token as string;
      const userId = regRes.body.data.user.id as number;

      const patchDisallowedOnly = await request(app)
        .patch("/api/auth/me")
        .set("Authorization", `Bearer ${token}`)
        .send({ role: "admin", email: "x@y.com", passwordHash: "x" });
      expect(patchDisallowedOnly.status).toBe(400);

      const patchMixed = await request(app)
        .patch("/api/auth/me")
        .set("Authorization", `Bearer ${token}`)
        .send({
          name: "Safe Name",
          role: "admin",
          email: "x@y.com",
          passwordHash: "x",
        });
      expect(patchMixed.status).toBe(200);
      expect(patchMixed.body.data.role).toBe("guest");
      expect(patchMixed.body.data.email).toBe("adversarial.user@example.com");
      expect(patchMixed.body.data).not.toHaveProperty("passwordHash");

      const dbUser = mockPrisma.__store.users.find((u) => u.id === userId)!;
      expect(dbUser.role).toBe("guest");
      expect(dbUser.email).toBe("adversarial.user@example.com");
      expect(dbUser.passwordHash).not.toBe("x");

      const meRes = await request(app)
        .get("/api/auth/me")
        .set("Authorization", `Bearer ${token}`);
      expect(meRes.status).toBe(200);
      expect(meRes.body.data).not.toHaveProperty("passwordHash");
    });

    it("bootstraps env without .env in development/test and throws in production when JWT_SECRET is missing or short", () => {
      expect(env.JWT_SECRET.length).toBeGreaterThanOrEqual(32);

      const devEnv = parseEnv({ NODE_ENV: "development" });
      expect(devEnv.JWT_SECRET.length).toBeGreaterThanOrEqual(32);

      const testEnv = parseEnv({ NODE_ENV: "test" });
      expect(testEnv.JWT_SECRET.length).toBeGreaterThanOrEqual(32);

      expect(() => parseEnv({ NODE_ENV: "production" })).toThrow();
      expect(() =>
        parseEnv({ NODE_ENV: "production", JWT_SECRET: "short-secret" })
      ).toThrow();
      expect(() =>
        parseEnv({ NODE_ENV: "production", JWT_SECRET: " ".repeat(40) })
      ).toThrow();

      const prodEnv = parseEnv({
        NODE_ENV: "production",
        JWT_SECRET: "a".repeat(32),
      });
      expect(prodEnv.JWT_SECRET).toBe("a".repeat(32));
    });
  });
});
