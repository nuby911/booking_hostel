import type { Prisma, PrismaClient } from "@prisma/client";
import { Router, type NextFunction, type Request, type Response } from "express";
import { z } from "zod";
import { requireAdmin, requireAuth } from "../../middlewares/auth.middleware";
import { getValidated, validate } from "../../middlewares/validate.middleware";
import { sendSuccess } from "../../utils/response";
import { IntegrationsService } from "../enterprise/integrations.service";
import { EnterpriseReportsService } from "../enterprise/reports.service";
import { BackupService, type HosteliaBackupSnapshot } from "./backup.service";

const FALLBACK_HOLIDAYS_2026 = [
  { date: "2026-01-01", localName: "Tahun Baru 2026 Masehi" },
  { date: "2026-03-19", localName: "Hari Suci Nyepi" },
  { date: "2026-03-20", localName: "Hari Raya Idul Fitri 1447H" },
  { date: "2026-05-01", localName: "Hari Buruh Internasional" },
  { date: "2026-08-17", localName: "Hari Kemerdekaan RI" },
  { date: "2026-12-25", localName: "Hari Raya Natal" },
];

const HOLIDAY_CACHE = new Map<number, { expiresAt: number; data: unknown[] }>();

const enqueueJobSchema = z.object({
  jobType: z.enum(["refresh_daily_revenue", "process_email_queue", "retry_webhooks"]),
  payload: z.record(z.unknown()).optional(),
});

const restoreSchema = z.object({
  snapshot: z.custom<HosteliaBackupSnapshot>(),
  dryRun: z.boolean().optional(),
});

const pitrSchema = z.object({
  targetTimestamp: z.string().datetime(),
  tableName: z.string().trim().optional(),
});

export function createInfraPublicRouter(prisma: PrismaClient): Router {
  const router = Router();

  /**
   * Public Service Health endpoint checking live database connectivity & system telemetry.
   */
  router.get("/status", async (_req: Request, res: Response) => {
    let dbOk = false;
    let roomsCount = 0;
    try {
      roomsCount = await prisma.room.count();
      dbOk = true;
    } catch {
      dbOk = false;
    }
    sendSuccess(
      res,
      {
        status: dbOk ? "healthy" : "degraded",
        database: dbOk ? "connected" : "disconnected",
        roomsCount,
        uptimeSeconds: Math.round(process.uptime()),
        memoryRssMb: Math.round(process.memoryUsage().rss / (1024 * 1024)),
        timestamp: new Date().toISOString(),
      },
      "OK",
      dbOk ? 200 : 503
    );
  });

  /**
   * OpenAPI 3.0 endpoint specification for interactive documentation & client generation.
   */
  router.get("/docs", (_req: Request, res: Response) => {
    sendSuccess(
      res,
      {
        openapi: "3.0.3",
        info: {
          title: "HOSTELIA Enterprise API",
          version: "2.0.0",
          description: "Sistem Informasi Manajemen & Pemesanan Kamar Hostel Berbasis AI Chatbot dan Midtrans.",
        },
        servers: [{ url: "/api" }, { url: "/api/v1" }, { url: "/api/v2" }],
        paths: {
          "/auth/login": { post: { summary: "Autentikasi & sesi perangkat + proteksi lockout" } },
          "/auth/google": { post: { summary: "OAuth2 Google Sign-In" } },
          "/rooms/search": { get: { summary: "Pencarian kamar Full-Text terurut & terpaginasi" } },
          "/promos/validate": { post: { summary: "Validasi kode promo & perhitungan diskon server-side" } },
          "/reservations": { post: { summary: "Buat reservasi + dukungan Idempotency-Key & Snap Midtrans" } },
          "/ai/chat": { post: { summary: "Asisten AI Gemini dengan tool database, kuota, masker PII, & HITL" } },
          "/rbac/matrix": { get: { summary: "Matriks Role-Permission hierarkis & Maker-Checker" } },
          "/audit/verify-chain": { get: { summary: "Verifikasi integritas SHA-256 hash chain Audit Log" } },
          "/admin/reports/crosstab": { get: { summary: "Cross-tab pendapatan kamar per bulan" } },
          "/admin/system/backup": { get: { summary: "Ekspor snapshot backup checksum SHA-256" } },
        },
      },
      "OK",
      200
    );
  });

  /**
   * Cached external Indonesian national holiday lookup with resilient offline fallback.
   */
  router.get("/hostel/holidays", async (req: Request, res: Response) => {
    const year = Number(req.query.year) || 2026;
    const now = Date.now();
    const cached = HOLIDAY_CACHE.get(year);
    if (cached && cached.expiresAt > now) {
      sendSuccess(res, { year, source: "cache", holidays: cached.data }, "OK", 200);
      return;
    }

    try {
      const resp = await fetch(`https://date.nager.at/api/v3/PublicHolidays/${year}/ID`, {
        signal: AbortSignal.timeout(2500),
      });
      if (resp.ok) {
        const json = (await resp.json()) as Array<{ date: string; localName: string }>;
        const mapped = json.slice(0, 20).map((h) => ({ date: h.date, localName: h.localName }));
        HOLIDAY_CACHE.set(year, { expiresAt: now + 6 * 60 * 60 * 1000, data: mapped });
        sendSuccess(res, { year, source: "live", holidays: mapped }, "OK", 200);
        return;
      }
    } catch {
      // Fallback safely when offline or network restricted
    }

    HOLIDAY_CACHE.set(year, { expiresAt: now + 30 * 60 * 1000, data: FALLBACK_HOLIDAYS_2026 });
    sendSuccess(
      res,
      { year, source: "fallback_cache", holidays: FALLBACK_HOLIDAYS_2026 },
      "OK",
      200
    );
  });

  return router;
}

export function createInfraAdminRouter(prisma: PrismaClient): Router {
  const router = Router();
  const backupService = new BackupService(prisma);
  const integrations = new IntegrationsService(prisma);
  const reports = new EnterpriseReportsService(prisma);

  router.use(requireAuth, requireAdmin);

  // Admin System Health Overview
  router.get("/health", async (_req: Request, res: Response, next: NextFunction) => {
    try {
      const [queuedJobs, pendingEmails, failedWebhooks, errorLogsCount, activeSessions] =
        await Promise.all([
          prisma.backgroundJob.count({ where: { status: "queued" } }),
          prisma.emailQueue.count({ where: { status: "pending" } }),
          prisma.webhookDelivery.count({ where: { status: "failed" } }),
          prisma.errorLog.count(),
          prisma.userSession.count({ where: { revokedAt: null } }),
        ]);

      sendSuccess(
        res,
        {
          status: "ok",
          uptimeSeconds: Math.round(process.uptime()),
          memoryRssMb: Math.round(process.memoryUsage().rss / (1024 * 1024)),
          queues: {
            queuedJobs,
            pendingEmails,
            failedWebhooks,
          },
          errorLogsCount,
          activeSessions,
        },
        "OK",
        200
      );
    } catch (err) {
      next(err);
    }
  });

  // Background Jobs
  router.get("/jobs", async (_req: Request, res: Response, next: NextFunction) => {
    try {
      const jobs = await prisma.backgroundJob.findMany({
        orderBy: [{ createdAt: "desc" }],
        take: 80,
      });
      sendSuccess(res, jobs, "OK", 200);
    } catch (err) {
      next(err);
    }
  });

  router.post("/jobs", validate({ body: enqueueJobSchema }), async (_req, res, next) => {
    try {
      const { body } = getValidated<z.infer<typeof enqueueJobSchema>>(res);
      const job = await prisma.backgroundJob.create({
        data: {
          jobType: body.jobType,
          payload: (body.payload ?? {}) as Prisma.InputJsonValue,
          status: "queued",
        },
      });
      sendSuccess(res, job, "Background job masuk antrean", 201);
    } catch (err) {
      next(err);
    }
  });

  router.post("/jobs/run", async (_req, res, next) => {
    try {
      const queued = await prisma.backgroundJob.findMany({
        where: { status: "queued" },
        take: 20,
      });

      const executed = [];
      for (const job of queued) {
        await prisma.backgroundJob.update({
          where: { id: job.id },
          data: { status: "running", attempts: job.attempts + 1 },
        });
        try {
          let result: unknown = {};
          if (job.jobType === "refresh_daily_revenue") {
            result = { daysUpdated: (await reports.refreshAndGetRevenueTrends(30)).length };
          } else if (job.jobType === "process_email_queue") {
            result = await integrations.processEmailQueue();
          } else if (job.jobType === "retry_webhooks") {
            result = await integrations.retryFailedDeliveries();
          }

          const done = await prisma.backgroundJob.update({
            where: { id: job.id },
            data: {
              status: "completed",
              resultJson: result as Prisma.InputJsonValue,
              completedAt: new Date(),
            },
          });
          executed.push(done);
        } catch (err) {
          const failed = await prisma.backgroundJob.update({
            where: { id: job.id },
            data: {
              status: "failed",
              errorMessage: err instanceof Error ? err.message : "Job gagal",
            },
          });
          executed.push(failed);
        }
      }

      sendSuccess(res, { processed: executed.length, jobs: executed }, "Antrean job dijalankan", 200);
    } catch (err) {
      next(err);
    }
  });

  // Backup, Restore & Point-In-Time Recovery (PITR)
  router.get("/backup", async (_req, res, next) => {
    try {
      sendSuccess(res, await backupService.exportSnapshot(), "Snapshot backup dibuat", 200);
    } catch (err) {
      next(err);
    }
  });

  router.post("/restore", validate({ body: restoreSchema }), async (_req, res, next) => {
    try {
      const { body } = getValidated<z.infer<typeof restoreSchema>>(res);
      sendSuccess(
        res,
        await backupService.restoreFromSnapshot(body.snapshot, { dryRun: body.dryRun }),
        body.dryRun ? "Dry-run restore valid" : "Pemulihan backup selesai",
        200
      );
    } catch (err) {
      next(err);
    }
  });

  router.post("/pitr-preview", validate({ body: pitrSchema }), async (_req, res, next) => {
    try {
      const { body } = getValidated<z.infer<typeof pitrSchema>>(res);
      sendSuccess(
        res,
        await backupService.previewPointInTime(body.targetTimestamp, body.tableName),
        "Simulasi PITR selesai",
        200
      );
    } catch (err) {
      next(err);
    }
  });

  return router;
}
