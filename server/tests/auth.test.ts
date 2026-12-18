import crypto from "node:crypto";
import bcrypt from "bcryptjs";
import express from "express";
import jwt from "jsonwebtoken";
import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { runSeed } from "../prisma/seed-data";
import { createApp } from "../src/app";
import type { EmailGateway, EmailPayload } from "../src/config/email";
import { env } from "../src/config/env";
import { requireAdmin, requireAuth } from "../src/middlewares/auth.middleware";
import { sendSuccess } from "../src/utils/response";
import { createMockPrisma, type MockPrismaClient } from "./helpers/mock-prisma";

const fastHash = (plain: string) => bcrypt.hash(plain, 4);

describe("Auth API (/api/auth) & Auth Middlewares", () => {
  let mockPrisma: MockPrismaClient;
  let app: ReturnType<typeof createApp>;

  beforeEach(async () => {
    mockPrisma = createMockPrisma();
    await runSeed(mockPrisma, fastHash, new Date("2026-12-04T12:00:00.000Z"));
    app = createApp(mockPrisma);
  });

  describe("POST /api/auth/register", () => {
    it("creates guest user (ignoring role tampering), returns token + user without passwordHash, and normalizes blank phone to null", async () => {
      const res = await request(app).post("/api/auth/register").send({
        name: "Siti Aminah",
        email: "  Siti.Aminah@Example.com ",
        phone: "   ",
        password: "Password123!",
        role: "admin",
      });

      expect(res.status).toBe(201);
      expect(res.body.success).toBe(true);
      expect(res.body.message).toBe("Registrasi berhasil");
      expect(typeof res.body.data.token).toBe("string");
      expect(res.body.data.token.length).toBeGreaterThan(20);
      expect(res.body.data.user).toEqual({
        id: expect.any(Number),
        name: "Siti Aminah",
        email: "siti.aminah@example.com",
        phone: null,
        role: "guest",
      });
      expect(res.body.data.user).not.toHaveProperty("passwordHash");
    });

    it("returns 409 on duplicate email (case-insensitive)", async () => {
      const res = await request(app).post("/api/auth/register").send({
        name: "Nadia Clone",
        email: "NADIA.PUTRI@EXAMPLE.COM",
        phone: "081200000000",
        password: "Password123!",
      });

      expect(res.status).toBe(409);
      expect(res.body).toEqual({
        success: false,
        message: "Email sudah terdaftar",
      });
    });

    it("returns 400 with validation errors array on invalid payload", async () => {
      const res = await request(app).post("/api/auth/register").send({
        name: "A",
        email: "bukan-email",
        password: "123",
      });

      expect(res.status).toBe(400);
      expect(res.body.success).toBe(false);
      expect(res.body.message).toBe("Validasi input gagal");
      expect(Array.isArray(res.body.errors)).toBe(true);
      expect(res.body.errors.length).toBeGreaterThanOrEqual(3);
      const fields = res.body.errors.map(
        (e: { field: string }) => e.field
      );
      expect(fields).toEqual(
        expect.arrayContaining(["name", "email", "password"])
      );
    });
  });

  describe("POST /api/auth/login", () => {
    it("returns 200 with JWT and user without passwordHash for valid credentials", async () => {
      const res = await request(app).post("/api/auth/login").send({
        email: "NADIA.PUTRI@example.com",
        password: "GuestHostelia123!",
      });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.message).toBe("Login berhasil");
      expect(typeof res.body.data.token).toBe("string");
      expect(res.body.data.user).toEqual({
        id: expect.any(Number),
        name: "Nadia Putri",
        email: "nadia.putri@example.com",
        phone: "081234567890",
        role: "guest",
      });
      expect(res.body.data.user).not.toHaveProperty("passwordHash");
    });

    it("returns 401 on wrong password", async () => {
      const res = await request(app).post("/api/auth/login").send({
        email: "nadia.putri@example.com",
        password: "WrongPassword!",
      });

      expect(res.status).toBe(401);
      expect(res.body).toEqual({
        success: false,
        message: "Email atau password salah",
      });
    });

    it("returns 401 on unknown email", async () => {
      const res = await request(app).post("/api/auth/login").send({
        email: "tidak.ada@example.com",
        password: "GuestHostelia123!",
      });

      expect(res.status).toBe(401);
      expect(res.body).toEqual({
        success: false,
        message: "Email atau password salah",
      });
    });
  });

  describe("GET /api/auth/me", () => {
    it("returns 200 user profile without passwordHash when Bearer token is valid", async () => {
      const loginRes = await request(app).post("/api/auth/login").send({
        email: "nadia.putri@example.com",
        password: "GuestHostelia123!",
      });

      const token = loginRes.body.data.token as string;
      const res = await request(app)
        .get("/api/auth/me")
        .set("Authorization", `Bearer ${token}`);

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data).toMatchObject({
        id: expect.any(Number),
        name: "Nadia Putri",
        email: "nadia.putri@example.com",
        phone: "081234567890",
        role: "guest",
      });
      expect(typeof res.body.data.createdAt).toBe("string");
      expect(res.body.data).not.toHaveProperty("passwordHash");
    });

    it("returns 401 when Authorization header is missing", async () => {
      const res = await request(app).get("/api/auth/me");
      expect(res.status).toBe(401);
      expect(res.body.success).toBe(false);
    });

    it("returns 401 when Bearer token is malformed", async () => {
      const res = await request(app)
        .get("/api/auth/me")
        .set("Authorization", "Bearer not-a-valid-jwt");
      expect(res.status).toBe(401);
      expect(res.body.success).toBe(false);
    });

    it("returns 401 when Authorization scheme is invalid", async () => {
      const res = await request(app)
        .get("/api/auth/me")
        .set("Authorization", "Basic abc123");
      expect(res.status).toBe(401);
      expect(res.body.success).toBe(false);
    });

    it("returns 401 when Bearer token is expired", async () => {
      const expiredToken = jwt.sign(
        { sub: 2, email: "nadia.putri@example.com", role: "guest" },
        env.JWT_SECRET,
        { algorithm: "HS256", expiresIn: -10 }
      );

      const res = await request(app)
        .get("/api/auth/me")
        .set("Authorization", `Bearer ${expiredToken}`);

      expect(res.status).toBe(401);
      expect(res.body.success).toBe(false);
    });
  });

  describe("PATCH /api/auth/me", () => {
    it("updates name and clears phone to null when phone is empty string, while ignoring role/email tampering", async () => {
      const loginRes = await request(app).post("/api/auth/login").send({
        email: "nadia.putri@example.com",
        password: "GuestHostelia123!",
      });
      const token = loginRes.body.data.token as string;

      const res = await request(app)
        .patch("/api/auth/me")
        .set("Authorization", `Bearer ${token}`)
        .send({
          name: "Nadia Updated",
          phone: "",
          role: "admin",
          email: "hacked@example.com",
        });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.message).toBe("Profil diperbarui");
      expect(res.body.data).toEqual({
        id: loginRes.body.data.user.id,
        name: "Nadia Updated",
        email: "nadia.putri@example.com",
        phone: null,
        role: "guest",
      });
      expect(res.body.data).not.toHaveProperty("passwordHash");
    });

    it("returns 400 when body is empty {}", async () => {
      const loginRes = await request(app).post("/api/auth/login").send({
        email: "nadia.putri@example.com",
        password: "GuestHostelia123!",
      });
      const token = loginRes.body.data.token as string;

      const res = await request(app)
        .patch("/api/auth/me")
        .set("Authorization", `Bearer ${token}`)
        .send({});

      expect(res.status).toBe(400);
      expect(res.body.success).toBe(false);
    });

    it("returns 401 when unauthenticated", async () => {
      const res = await request(app)
        .patch("/api/auth/me")
        .send({ name: "Anon" });

      expect(res.status).toBe(401);
      expect(res.body.success).toBe(false);
    });
  });

  describe("requireAdmin middleware", () => {
    it("returns 401 unauthenticated, 403 for guest JWT, and 200 for admin JWT", async () => {
      const probeApp = express();
      probeApp.get("/probe/admin-only", requireAuth, requireAdmin, (req, res) => {
        sendSuccess(res, { user: req.user }, "OK", 200);
      });

      const unauthRes = await request(probeApp).get("/probe/admin-only");
      expect(unauthRes.status).toBe(401);
      expect(unauthRes.body.success).toBe(false);

      const guestLogin = await request(app).post("/api/auth/login").send({
        email: "nadia.putri@example.com",
        password: "GuestHostelia123!",
      });
      const guestRes = await request(probeApp)
        .get("/probe/admin-only")
        .set("Authorization", `Bearer ${guestLogin.body.data.token}`);
      expect(guestRes.status).toBe(403);
      expect(guestRes.body.success).toBe(false);

      const adminLogin = await request(app).post("/api/auth/login").send({
        email: "admin@hostelia.id",
        password: "AdminHostelia123!",
      });
      const adminRes = await request(probeApp)
        .get("/probe/admin-only")
        .set("Authorization", `Bearer ${adminLogin.body.data.token}`);
      expect(adminRes.status).toBe(200);
      expect(adminRes.body.success).toBe(true);
      expect(adminRes.body.data.user.role).toBe("admin");
    });
  });

  describe("Forgot & Reset Password Flow", () => {
    let sentEmails: EmailPayload[];
    let emailApp: ReturnType<typeof createApp>;

    beforeEach(() => {
      sentEmails = [];
      const mockEmailGateway: EmailGateway = {
        isConfigured: () => true,
        sendEmail: vi.fn(async (payload: EmailPayload) => {
          sentEmails.push(payload);
          return {
            delivered: true,
            provider: "resend" as const,
            messageId: `mock-msg-${sentEmails.length}`,
          };
        }),
      };
      emailApp = createApp(
        mockPrisma,
        undefined,
        undefined,
        undefined,
        mockEmailGateway
      );
    });

    it("returns generic 200 without sending email for unknown address (anti-enumeration)", async () => {
      const res = await request(emailApp)
        .post("/api/auth/forgot-password")
        .send({ email: "tidak.ada@example.com" });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.message).toContain("tautan reset password");
      expect(sentEmails).toHaveLength(0);
      expect(mockPrisma.__store.passwordResetTokens).toHaveLength(0);
    });

    it("stores SHA-256 hash (not raw token), verifies token, resets password single-use, and updates login credentials", async () => {
      const forgotRes = await request(emailApp)
        .post("/api/auth/forgot-password")
        .send({ email: "nadia.putri@example.com" });

      expect(forgotRes.status).toBe(200);
      expect(forgotRes.body.success).toBe(true);
      expect(sentEmails).toHaveLength(1);
      expect(sentEmails[0].to).toBe("nadia.putri@example.com");

      const tokenMatch = /\/reset-password\?token=([a-f0-9]{64})/.exec(
        sentEmails[0].text
      );
      expect(tokenMatch).not.toBeNull();
      const rawToken = tokenMatch![1];

      // Stored token must be SHA-256 hash, never raw token
      expect(mockPrisma.__store.passwordResetTokens).toHaveLength(1);
      const storedRecord = mockPrisma.__store.passwordResetTokens[0];
      expect(storedRecord.tokenHash).not.toBe(rawToken);
      expect(storedRecord.tokenHash).toBe(
        crypto.createHash("sha256").update(rawToken).digest("hex")
      );

      // Verify valid & invalid tokens
      const validVerify = await request(emailApp).get(
        `/api/auth/reset-password/verify?token=${rawToken}`
      );
      expect(validVerify.status).toBe(200);
      expect(validVerify.body.data).toEqual({ valid: true });

      const invalidVerify = await request(emailApp).get(
        "/api/auth/reset-password/verify?token=00000000000000000000000000000000"
      );
      expect(invalidVerify.status).toBe(200);
      expect(invalidVerify.body.data).toEqual({ valid: false });

      // Reset password succeeds
      const resetRes = await request(emailApp)
        .post("/api/auth/reset-password")
        .send({
          token: rawToken,
          newPassword: "NewSecurePassword123!",
        });
      expect(resetRes.status).toBe(200);
      expect(resetRes.body.data).toEqual({ reset: true });
      // Confirmation email also sent
      expect(sentEmails).toHaveLength(2);

      // Re-using same token fails (single-use)
      const reuseRes = await request(emailApp)
        .post("/api/auth/reset-password")
        .send({
          token: rawToken,
          newPassword: "AnotherPassword123!",
        });
      expect(reuseRes.status).toBe(400);

      // Old password no longer works; new password works
      const oldLogin = await request(emailApp).post("/api/auth/login").send({
        email: "nadia.putri@example.com",
        password: "GuestHostelia123!",
      });
      expect(oldLogin.status).toBe(401);

      const newLogin = await request(emailApp).post("/api/auth/login").send({
        email: "nadia.putri@example.com",
        password: "NewSecurePassword123!",
      });
      expect(newLogin.status).toBe(200);
    });

    it("rejects expired reset tokens with 400", async () => {
      const rawToken = crypto.randomBytes(32).toString("hex");
      const nadia = mockPrisma.__store.users.find(
        (u) => u.email === "nadia.putri@example.com"
      )!;
      await mockPrisma.passwordResetToken.create({
        data: {
          userId: nadia.id,
          tokenHash: crypto.createHash("sha256").update(rawToken).digest("hex"),
          expiresAt: new Date(Date.now() - 60_000),
        },
      });

      const verifyRes = await request(emailApp).get(
        `/api/auth/reset-password/verify?token=${rawToken}`
      );
      expect(verifyRes.status).toBe(200);
      expect(verifyRes.body.data).toEqual({ valid: false });

      const resetRes = await request(emailApp)
        .post("/api/auth/reset-password")
        .send({
          token: rawToken,
          newPassword: "ExpiredPassword123!",
        });
      expect(resetRes.status).toBe(400);
    });
  });
});
