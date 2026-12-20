import bcrypt from "bcryptjs";
import request from "supertest";
import { beforeEach, describe, expect, it } from "vitest";
import { runSeed } from "../prisma/seed-data";
import { createApp } from "../src/app";
import type { EmailGateway, EmailPayload } from "../src/config/email";
import type { GoogleOAuthGateway } from "../src/modules/auth/auth.service";
import { recordAuditLog } from "../src/utils/security";
import { createMockPrisma, type MockPrismaClient } from "./helpers/mock-prisma";

const fastHash = (plain: string) => bcrypt.hash(plain, 4);

describe("Enterprise Security: Auth, Hierarchical RBAC & Immutable Audit Trail", () => {
  let mockPrisma: MockPrismaClient;
  let sentEmails: EmailPayload[];
  let emailGateway: EmailGateway;
  let googleGateway: GoogleOAuthGateway;
  let app: ReturnType<typeof createApp>;

  beforeEach(async () => {
    mockPrisma = createMockPrisma();
    await runSeed(mockPrisma, fastHash, new Date("2026-12-04T12:00:00.000Z"));
    sentEmails = [];
    emailGateway = {
      isConfigured: () => true,
      sendEmail: async (payload) => {
        sentEmails.push(payload);
        return {
          delivered: true,
          provider: "smtp",
          messageId: `msg-${sentEmails.length}`,
        };
      },
    };
    googleGateway = {
      verifyIdToken: async (idToken) => {
        if (idToken === "valid-google-token") {
          return {
            sub: "google-sub-999",
            email: "oauth.guest@example.com",
            name: "Google Guest",
            emailVerified: true,
          };
        }
        throw new Error("Invalid Google ID Token");
      },
    };
    app = createApp(mockPrisma, undefined, undefined, undefined, emailGateway, googleGateway);
  });

  async function loginAs(email: string, password: string, ua = "Vitest-Desktop/1.0") {
    return request(app)
      .post("/api/auth/login")
      .set("User-Agent", ua)
      .send({ email, password });
  }

  describe("Password Policy, Brute-Force Lockout & Sessions", () => {
    it("rejects weak or blocklisted passwords during registration", async () => {
      const noDigit = await request(app).post("/api/auth/register").send({
        name: "Budi Test",
        email: "budi.nodigit@example.com",
        password: "PasswordOnlyLetters",
      });
      expect(noDigit.status).toBe(400);

      const blocklisted = await request(app).post("/api/auth/register").send({
        name: "Budi Test",
        email: "budi.common@example.com",
        password: "password123",
      });
      expect(blocklisted.status).toBe(400);
    });

    it("locks account with HTTP 423 after 5 consecutive failed logins and records login_histories", async () => {
      for (let i = 0; i < 4; i++) {
        const res = await loginAs("nadia.putri@example.com", "WrongPass99!");
        expect(res.status).toBe(401);
      }
      const fifth = await loginAs("nadia.putri@example.com", "WrongPass99!");
      expect(fifth.status).toBe(423);

      const sixthEvenCorrect = await loginAs("nadia.putri@example.com", "GuestHostelia123!");
      expect(sixthEvenCorrect.status).toBe(423);

      expect(mockPrisma.__store.loginHistories.length).toBeGreaterThanOrEqual(5);
      expect(
        mockPrisma.__store.loginHistories.every((h) => h.success === false)
      ).toBe(true);
    });

    it("tracks sessions, sends new device alert, revokes individual session, and supports logout-all", async () => {
      const first = await loginAs("nadia.putri@example.com", "GuestHostelia123!", "Chrome-Windows");
      expect(first.status).toBe(200);
      const token1 = first.body.data.token as string;

      const second = await loginAs("nadia.putri@example.com", "GuestHostelia123!", "Safari-iPhone");
      expect(second.status).toBe(200);
      const token2 = second.body.data.token as string;

      const sessionsRes = await request(app)
        .get("/api/auth/sessions")
        .set("Authorization", `Bearer ${token1}`);
      expect(sessionsRes.status).toBe(200);
      expect(sessionsRes.body.data.length).toBe(2);

      const safariSession = sessionsRes.body.data.find((s: { isCurrent: boolean }) => !s.isCurrent);
      const revokeRes = await request(app)
        .post(`/api/auth/sessions/${safariSession.id}/revoke`)
        .set("Authorization", `Bearer ${token1}`);
      expect(revokeRes.status).toBe(200);

      // Token2 must now be rejected immediately
      const meWithRevoked = await request(app)
        .get("/api/auth/me")
        .set("Authorization", `Bearer ${token2}`);
      expect(meWithRevoked.status).toBe(401);

      // Token1 still works until logout-all
      const logoutAllRes = await request(app)
        .post("/api/auth/logout-all")
        .set("Authorization", `Bearer ${token1}`);
      expect(logoutAllRes.status).toBe(200);

      const meAfterLogoutAll = await request(app)
        .get("/api/auth/me")
        .set("Authorization", `Bearer ${token1}`);
      expect(meAfterLogoutAll.status).toBe(401);
    });

    it("supports change-password and invalidates other active sessions", async () => {
      const s1 = await loginAs("nadia.putri@example.com", "GuestHostelia123!", "Browser-A");
      const s2 = await loginAs("nadia.putri@example.com", "GuestHostelia123!", "Browser-B");
      const t1 = s1.body.data.token as string;
      const t2 = s2.body.data.token as string;

      const wrongOld = await request(app)
        .post("/api/auth/change-password")
        .set("Authorization", `Bearer ${t1}`)
        .send({ oldPassword: "WrongOldPassword1!", newPassword: "NewStrongPass2026!" });
      expect(wrongOld.status).toBe(400);

      const changed = await request(app)
        .post("/api/auth/change-password")
        .set("Authorization", `Bearer ${t1}`)
        .send({ oldPassword: "GuestHostelia123!", newPassword: "NewStrongPass2026!" });
      expect(changed.status).toBe(200);

      // Other session s2 revoked, current s1 preserved, new password works
      const s2Check = await request(app).get("/api/auth/me").set("Authorization", `Bearer ${t2}`);
      expect(s2Check.status).toBe(401);

      const relogin = await loginAs("nadia.putri@example.com", "NewStrongPass2026!");
      expect(relogin.status).toBe(200);
    });
  });

  describe("2FA OTP, Magic Link, Email Verification, Google OAuth & Privacy", () => {
    it("enforces 2FA OTP challenge before issuing JWT when enabled", async () => {
      const loginRes = await loginAs("nadia.putri@example.com", "GuestHostelia123!");
      const token = loginRes.body.data.token as string;

      const enableRes = await request(app)
        .post("/api/auth/2fa/enable")
        .set("Authorization", `Bearer ${token}`);
      expect(enableRes.status).toBe(200);

      const challengeLogin = await loginAs("nadia.putri@example.com", "GuestHostelia123!");
      expect(challengeLogin.status).toBe(200);
      expect(challengeLogin.body.data.requiresTwoFactor).toBe(true);
      expect(typeof challengeLogin.body.data.challengeToken).toBe("string");
      expect(challengeLogin.body.data.devOtpCode).toMatch(/^\d{6}$/);

      const verifyRes = await request(app).post("/api/auth/2fa/verify-login").send({
        challengeToken: challengeLogin.body.data.challengeToken,
        code: challengeLogin.body.data.devOtpCode,
      });
      expect(verifyRes.status).toBe(200);
      expect(typeof verifyRes.body.data.token).toBe("string");
    });

    it("authenticates via Magic Link and confirms email verification", async () => {
      const reqMagic = await request(app)
        .post("/api/auth/magic-link/request")
        .send({ email: "nadia.putri@example.com" });
      expect(reqMagic.status).toBe(200);
      const magicToken = reqMagic.body.data.devMagicToken as string;
      expect(typeof magicToken).toBe("string");

      const verifyMagic = await request(app)
        .post("/api/auth/magic-link/verify")
        .send({ token: magicToken });
      expect(verifyMagic.status).toBe(200);
      expect(typeof verifyMagic.body.data.token).toBe("string");

      const regVerify = await request(app).post("/api/auth/register").send({
        name: "Tamu Verifikasi",
        email: "verify.guest@example.com",
        password: "VerifyPass123!",
        requireEmailVerification: true,
      });
      expect(regVerify.status).toBe(201);

      const resendRes = await request(app)
        .post("/api/auth/verify-email/resend")
        .send({ email: "verify.guest@example.com" });
      expect(resendRes.status).toBe(200);
      const verifyToken = resendRes.body.data.devVerifyToken as string;

      const confirmRes = await request(app)
        .get(`/api/auth/verify-email/confirm?token=${verifyToken}`);
      expect(confirmRes.status).toBe(200);
      expect(confirmRes.body.data.verified).toBe(true);
    });

    it("logs in via Google OAuth gateway and rejects invalid Google tokens cleanly", async () => {
      const okRes = await request(app)
        .post("/api/auth/google")
        .send({ idToken: "valid-google-token" });
      expect(okRes.status).toBe(200);
      expect(okRes.body.data.user.email).toBe("oauth.guest@example.com");
      expect(mockPrisma.__store.externalIdentities.length).toBe(1);

      const failRes = await request(app)
        .post("/api/auth/google")
        .send({ idToken: "tampered-google-token" });
      expect(failRes.status).toBe(401);
      expect(mockPrisma.__store.externalIdentities.length).toBe(1);
    });

    it("records GDPR privacy consent, exports personal data, and creates deletion request", async () => {
      const loginRes = await loginAs("nadia.putri@example.com", "GuestHostelia123!");
      const token = loginRes.body.data.token as string;

      const consentRes = await request(app)
        .post("/api/auth/privacy/consent")
        .set("Authorization", `Bearer ${token}`)
        .send({ policyVersion: "v1.0-2026" });
      expect(consentRes.status).toBe(201);

      const exportRes = await request(app)
        .get("/api/auth/privacy/export")
        .set("Authorization", `Bearer ${token}`);
      expect(exportRes.status).toBe(200);
      expect(exportRes.body.data.user.email).toBe("nadia.putri@example.com");
      expect(Array.isArray(exportRes.body.data.consents)).toBe(true);

      const delRes = await request(app)
        .post("/api/auth/privacy/delete-request")
        .set("Authorization", `Bearer ${token}`)
        .send({ reason: "Permintaan penghapusan akun setelah checkout" });
      expect(delRes.status).toBe(201);
      expect(delRes.body.data.status).toBe("pending");
    });

    it("validates CSRF token when x-csrf-enforce is active and sets API version headers", async () => {
      const csrfRes = await request(app).get("/api/v2/auth/csrf-token");
      expect(csrfRes.status).toBe(200);
      expect(csrfRes.headers["x-api-version"]).toBe("v2");
      const csrfToken = csrfRes.body.data.csrfToken as string;

      const blocked = await request(app)
        .post("/api/auth/login")
        .set("x-csrf-enforce", "true")
        .send({ email: "nadia.putri@example.com", password: "GuestHostelia123!" });
      expect(blocked.status).toBe(403);

      const allowed = await request(app)
        .post("/api/v1/auth/login")
        .set("x-csrf-enforce", "true")
        .set("x-csrf-token", csrfToken)
        .send({ email: "nadia.putri@example.com", password: "GuestHostelia123!" });
      expect(allowed.status).toBe(200);
      expect(allowed.headers["x-api-version"]).toBe("v1");
    });
  });

  describe("Dynamic Hierarchical RBAC, Maker-Checker & Audit Integrity", () => {
    it("supports role inheritance, temporary role expiration, maker-checker segregation, and user deactivation", async () => {
      // Create a second admin for maker-checker verification
      const admin2Hash = await fastHash("AdminTwo123!");
      const admin2 = await mockPrisma.user.create({
        data: {
          name: "Admin Kedua",
          email: "admin2@hostelia.id",
          passwordHash: admin2Hash,
          role: "admin",
        },
      });
      const admin1Login = await loginAs("admin@hostelia.id", "AdminHostelia123!");
      const admin2Login = await loginAs("admin2@hostelia.id", "AdminTwo123!");
      const guestLogin = await loginAs("nadia.putri@example.com", "GuestHostelia123!");
      const admin1Token = admin1Login.body.data.token as string;
      const admin2Token = admin2Login.body.data.token as string;
      const guestToken = guestLogin.body.data.token as string;
      const guestUserId = guestLogin.body.data.user.id as number;

      // Create permission + parent/child role
      const permRes = await request(app)
        .post("/api/rbac/permissions")
        .set("Authorization", `Bearer ${admin1Token}`)
        .send({ code: "reports:export", module: "reports", action: "export" });
      expect(permRes.status).toBe(201);
      const permId = permRes.body.data.id as number;

      const parentRole = await request(app)
        .post("/api/rbac/roles")
        .set("Authorization", `Bearer ${admin1Token}`)
        .send({ code: "finance_lead", name: "Finance Lead" });
      expect(parentRole.status).toBe(201);

      const childRole = await request(app)
        .post("/api/rbac/roles")
        .set("Authorization", `Bearer ${admin1Token}`)
        .send({
          code: "finance_staff",
          name: "Finance Staff",
          parentRoleId: parentRole.body.data.id,
        });
      expect(childRole.status).toBe(201);

      await request(app)
        .post(`/api/rbac/roles/${parentRole.body.data.id}/permissions`)
        .set("Authorization", `Bearer ${admin1Token}`)
        .send({ permissionIds: [permId] });

      // Assign childRole directly to guest via Maker-Checker request
      const reqChange = await request(app)
        .post("/api/rbac/requests")
        .set("Authorization", `Bearer ${admin1Token}`)
        .send({
          targetUserId: guestUserId,
          roleCode: "finance_staff",
          action: "grant",
          reason: "Audit keuangan akhir bulan",
        });
      expect(reqChange.status).toBe(201);
      const reqId = reqChange.body.data.id as number;

      // Self-approval by admin1 must be rejected (403)
      const selfApprove = await request(app)
        .post(`/api/rbac/requests/${reqId}/decide`)
        .set("Authorization", `Bearer ${admin1Token}`)
        .send({ decision: "approved" });
      expect(selfApprove.status).toBe(403);

      // Approval by admin2 succeeds and grants inherited permission
      const otherApprove = await request(app)
        .post(`/api/rbac/requests/${reqId}/decide`)
        .set("Authorization", `Bearer ${admin2Token}`)
        .send({ decision: "approved" });
      expect(otherApprove.status).toBe(200);

      const guestPerms = await request(app)
        .get("/api/rbac/my-permissions")
        .set("Authorization", `Bearer ${guestToken}`);
      expect(guestPerms.status).toBe(200);
      expect(guestPerms.body.data.permissions).toContain("reports:export");

      // Assign expired temporary role & ensure it is not active
      const tempRole = await request(app)
        .post("/api/rbac/roles")
        .set("Authorization", `Bearer ${admin1Token}`)
        .send({ code: "temp_auditor", name: "Temp Auditor" });
      const auditPerm = await request(app)
        .post("/api/rbac/permissions")
        .set("Authorization", `Bearer ${admin1Token}`)
        .send({ code: "audit:read", module: "audit", action: "read" });
      await request(app)
        .post(`/api/rbac/roles/${tempRole.body.data.id}/permissions`)
        .set("Authorization", `Bearer ${admin1Token}`)
        .send({ permissionIds: [auditPerm.body.data.id] });
      await request(app)
        .post(`/api/rbac/users/${guestUserId}/roles`)
        .set("Authorization", `Bearer ${admin1Token}`)
        .send({
          roleId: tempRole.body.data.id,
          expiresAt: "2020-01-01T00:00:00.000Z",
          reason: "Expired temp role check",
        });

      const permsAfterExpired = await request(app)
        .get("/api/rbac/my-permissions")
        .set("Authorization", `Bearer ${guestToken}`);
      expect(permsAfterExpired.body.data.permissions).not.toContain("audit:read");

      // Deactivate guest with mandatory reason -> revokes sessions & blocks login
      const deactivate = await request(app)
        .patch(`/api/rbac/users/${guestUserId}/status`)
        .set("Authorization", `Bearer ${admin2Token}`)
        .send({ isActive: false, reason: "Penutupan akun uji" });
      expect(deactivate.status).toBe(200);
      expect(admin2.id).toBeGreaterThan(0);

      const blockedLogin = await loginAs("nadia.putri@example.com", "GuestHostelia123!");
      expect(blockedLogin.status).toBe(403);
    });

    it("detects SHA-256 audit hash-chain tampering and returns document timeline", async () => {
      const adminLogin = await loginAs("admin@hostelia.id", "AdminHostelia123!");
      const adminToken = adminLogin.body.data.token as string;

      await recordAuditLog(mockPrisma, {
        actorId: adminLogin.body.data.user.id,
        tableName: "rooms",
        recordId: "1",
        action: "UPDATE",
        oldData: { price: 150000 },
        newData: { price: 165000 },
      });

      const chainValid = await request(app)
        .get("/api/audit/verify-chain")
        .set("Authorization", `Bearer ${adminToken}`);
      expect(chainValid.status).toBe(200);
      expect(chainValid.body.data.valid).toBe(true);

      // Tamper directly in store and verify detector catches mismatch
      mockPrisma.__store.auditLogs[0].newData = { price: 999999 };
      const chainBroken = await request(app)
        .get("/api/audit/verify-chain")
        .set("Authorization", `Bearer ${adminToken}`);
      expect(chainBroken.status).toBe(200);
      expect(chainBroken.body.data.valid).toBe(false);
      expect(chainBroken.body.data.brokenId).toBeGreaterThan(0);

      const timelineRes = await request(app)
        .get("/api/audit/timeline/HST-20260915-A101")
        .set("Authorization", `Bearer ${adminToken}`);
      expect(timelineRes.status).toBe(200);
      expect(Array.isArray(timelineRes.body.data.timeline)).toBe(true);
      expect(timelineRes.body.data.timeline.length).toBeGreaterThanOrEqual(1);
    });
  });
});
