import fs from "node:fs";
import path from "node:path";
import bcrypt from "bcryptjs";
import request from "supertest";
import { beforeEach, describe, expect, it } from "vitest";
import { runSeed } from "../prisma/seed-data";
import { seedEnterpriseDefaults } from "../prisma/seed-enterprise";
import { createApp } from "../src/app";
import { createMockPrisma, type MockPrismaClient } from "./helpers/mock-prisma";

const fastHash = (plain: string) => bcrypt.hash(plain, 4);

describe("Database DDL Logic, Enterprise Seeder, API Contract & Security Self-Audit", () => {
  let mockPrisma: MockPrismaClient;
  let app: ReturnType<typeof createApp>;

  beforeEach(async () => {
    mockPrisma = createMockPrisma();
    await runSeed(mockPrisma, fastHash, new Date("2026-12-04T12:00:00.000Z"));
    await seedEnterpriseDefaults(mockPrisma);
    app = createApp(mockPrisma);
  });

  describe("SQL Migration DDL & Database Objects Coverage", () => {
    it("declares all required PostgreSQL functions, triggers, procedures, views, constraints, GIN indexes & readonly role", () => {
      const migrationPath = path.resolve(
        __dirname,
        "../prisma/migrations/20261218213000_add_enterprise_modules/migration.sql"
      );
      const sql = fs.readFileSync(migrationPath, "utf-8");

      const requiredSqlObjects = [
        "fn_validate_booking_code",
        "fn_validate_identity_number",
        "fn_audit_row_change",
        "fn_guard_closed_period",
        "fn_guard_review_completed",
        "fn_sync_reservation_totals",
        "sp_checkout_reservation",
        "sp_expire_overdue_reservations",
        "sp_refresh_daily_revenue_summary",
        "sp_anonymize_user_pii",
        "v_dashboard_kpi",
        "v_public_rooms_limited",
        "v_guest_reservations_scoped",
        "USING GIN",
        "CHECK (",
        "hostelia_readonly",
      ];

      for (const symbol of requiredSqlObjects) {
        expect(sql).toContain(symbol);
      }
    });
  });

  describe("Enterprise Seeder Idempotency", () => {
    it("stays idempotent across repeated invocations without duplicating roles, permissions, or promos", async () => {
      const rolesBefore = mockPrisma.__store.roles.length;
      const permsBefore = mockPrisma.__store.permissions.length;
      const bindingsBefore = mockPrisma.__store.rolePermissions.length;
      const promosBefore = mockPrisma.__store.promos.length;

      const summary = await seedEnterpriseDefaults(mockPrisma);
      expect(summary.roles).toBe(4);
      expect(summary.permissions).toBe(7);
      expect(summary.promos).toBe(2);

      expect(mockPrisma.__store.roles.length).toBe(rolesBefore);
      expect(mockPrisma.__store.permissions.length).toBe(permsBefore);
      expect(mockPrisma.__store.rolePermissions.length).toBe(bindingsBefore);
      expect(mockPrisma.__store.promos.length).toBe(promosBefore);
    });
  });

  describe("API Contract Envelopes & Versioning Headers", () => {
    it("enforces consistent { success, message, data } envelope and X-API-Version across v1 & v2", async () => {
      const v1Status = await request(app).get("/api/v1/status");
      expect(v1Status.status).toBe(200);
      expect(v1Status.headers["x-api-version"]).toBe("v1");
      expect(v1Status.body).toMatchObject({
        success: true,
        message: "OK",
        data: { status: "healthy", database: "connected" },
      });

      const v2Docs = await request(app).get("/api/v2/docs");
      expect(v2Docs.status).toBe(200);
      expect(v2Docs.headers["x-api-version"]).toBe("v2");
      expect(v2Docs.body.success).toBe(true);
      expect(v2Docs.body.data.openapi).toBe("3.0.3");

      const searchRes = await request(app).get("/api/rooms/search?page=1&limit=3");
      expect(searchRes.status).toBe(200);
      expect(searchRes.body.success).toBe(true);
      expect(searchRes.body.data.pagination).toMatchObject({ page: 1, limit: 3 });

      const activePromos = await request(app).get("/api/promos/active");
      expect(activePromos.status).toBe(200);
      expect(activePromos.body.success).toBe(true);
      expect(activePromos.body.data.some((p: { code: string }) => p.code === "HOSTELIA10")).toBe(true);
    });
  });

  describe("Vulnerability & Access-Control Self-Audit", () => {
    it("handles SQLi/XSS query payloads safely and blocks unauthenticated access to protected routes", async () => {
      const sqliRes = await request(app).get(
        "/api/rooms/search?q=' OR 1=1; DROP TABLE rooms;--"
      );
      expect(sqliRes.status).toBe(200);
      expect(Array.isArray(sqliRes.body.data.items)).toBe(true);
      expect(mockPrisma.__store.rooms.length).toBe(6);

      const xssRes = await request(app).get(
        "/api/rooms/search?q=<script>alert(1)</script>"
      );
      expect(xssRes.status).toBe(200);
      expect(xssRes.headers["content-type"]).toContain("application/json");

      const protectedPaths = [
        "/api/admin/dashboard",
        "/api/admin/promos",
        "/api/admin/system/health",
        "/api/rbac/matrix",
        "/api/audit/verify-chain",
        "/api/notifications",
        "/api/auth/api-keys",
      ];
      for (const p of protectedPaths) {
        const res = await request(app).get(p);
        expect(res.status).toBe(401);
      }
    });
  });
});
