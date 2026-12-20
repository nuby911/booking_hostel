import type { PrismaClient } from "@prisma/client";
import { Router, type NextFunction, type Request, type Response } from "express";
import { z } from "zod";
import type { EmailGateway } from "../../config/email";
import { requireAdmin, requireAuth } from "../../middlewares/auth.middleware";
import { AppError } from "../../middlewares/error.middleware";
import { getValidated, validate } from "../../middlewares/validate.middleware";
import { sendUserNotification } from "../../utils/notifications";
import { sendSuccess } from "../../utils/response";
import { recordAuditLog } from "../../utils/security";
import { IntegrationsService } from "./integrations.service";
import { ClosedPeriodsService } from "./periods.service";
import { computePromoDiscount, PromosService } from "./promos.service";
import { EnterpriseReportsService } from "./reports.service";

const validatePromoSchema = z.object({
  code: z.string().trim().min(2).max(40),
  nights: z.coerce.number().int().min(1).max(60),
  subtotal: z.coerce.number().positive(),
});

const createPromoSchema = z.object({
  code: z.string().trim().min(2).max(40),
  name: z.string().trim().min(2).max(120),
  discountType: z.enum(["percent", "fixed"]).default("percent"),
  discountValue: z.coerce.number().positive(),
  maxUses: z.coerce.number().int().positive().max(100_000).default(100),
  minNights: z.coerce.number().int().min(1).max(60).default(1),
  validFrom: z.string().datetime(),
  validUntil: z.string().datetime(),
  isActive: z.boolean().optional(),
});

const togglePromoSchema = z.object({
  isActive: z.boolean(),
});

const closePeriodSchema = z.object({
  periodMonth: z.string().regex(/^\d{4}-\d{2}$/, "Format periode harus YYYY-MM"),
});

const reopenPeriodSchema = z.object({
  periodMonth: z.string().regex(/^\d{4}-\d{2}$/, "Format periode harus YYYY-MM"),
  reason: z.string().trim().min(4, "Alasan pembukaan periode wajib diisi").max(300),
});

const decideApprovalSchema = z.object({
  decision: z.enum(["approved", "rejected"]),
  decisionNote: z.string().trim().max(300).optional(),
});

const createApiKeySchema = z.object({
  name: z.string().trim().min(2).max(80),
});

const createWebhookSchema = z.object({
  targetUrl: z.string().url(),
  event: z.string().trim().min(3).max(60),
  secret: z.string().trim().min(8).max(120).optional(),
});

const comparisonQuerySchema = z.object({
  fromA: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  toA: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  fromB: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  toB: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
});

const crosstabQuerySchema = z.object({
  year: z.coerce.number().int().min(2020).max(2040).default(2026),
});

const trendsQuerySchema = z.object({
  days: z.coerce.number().int().min(1).max(90).default(14),
});

const dynamicQuerySchema = z.object({
  entity: z.enum(["reservations", "payments", "rooms"]),
  filters: z
    .array(
      z.object({
        field: z.string().trim().min(1),
        op: z.enum(["eq", "gte", "lte", "contains"]),
        value: z.string(),
      })
    )
    .optional(),
  sortBy: z.string().trim().optional(),
  sortDir: z.enum(["asc", "desc"]).optional(),
  limit: z.coerce.number().int().positive().max(200).optional(),
});

const scheduledReportSchema = z.object({
  recipientEmail: z.string().email().optional(),
});

const idParamSchema = z.object({
  id: z.coerce.number().int().positive(),
});

export function createPromosRouter(prisma: PrismaClient): Router {
  const router = Router();
  const service = new PromosService(prisma);

  router.get("/active", async (_req: Request, res: Response, next: NextFunction) => {
    try {
      const now = Date.now();
      const rows = await service.listPromos(true);
      const currentlyValid = rows.filter(
        (p) =>
          new Date(p.validFrom).getTime() <= now &&
          new Date(p.validUntil).getTime() >= now &&
          p.usedCount < p.maxUses
      );
      sendSuccess(res, currentlyValid, "OK", 200);
    } catch (err) {
      next(err);
    }
  });

  router.post(
    "/validate",
    validate({ body: validatePromoSchema }),
    async (_req: Request, res: Response, next: NextFunction) => {
      try {
        const { body } = getValidated<z.infer<typeof validatePromoSchema>>(res);
        const computed = await computePromoDiscount(
          prisma,
          body.code,
          body.nights,
          body.subtotal
        );
        sendSuccess(res, computed, "Kode promo valid", 200);
      } catch (err) {
        next(err);
      }
    }
  );

  return router;
}

export function createApiKeysRouter(prisma: PrismaClient): Router {
  const router = Router();
  const service = new IntegrationsService(prisma);

  router.use(requireAuth);

  router.get("/", async (req: Request, res: Response, next: NextFunction) => {
    try {
      sendSuccess(res, await service.listMyApiKeys(req.user!.id), "OK", 200);
    } catch (err) {
      next(err);
    }
  });

  router.post("/", validate({ body: createApiKeySchema }), async (req, res, next) => {
    try {
      const { body } = getValidated<z.infer<typeof createApiKeySchema>>(res);
      sendSuccess(res, await service.createApiKey(req.user!.id, body.name), "API key dibuat", 201);
    } catch (err) {
      next(err);
    }
  });

  router.delete("/:id", validate({ params: idParamSchema }), async (req, res, next) => {
    try {
      const { params } = getValidated<unknown, unknown, { id: number }>(res);
      sendSuccess(res, await service.revokeApiKey(req.user!.id, params.id), "API key dicabut", 200);
    } catch (err) {
      next(err);
    }
  });

  return router;
}

export function createEnterpriseAdminRouter(
  prisma: PrismaClient,
  emailGateway?: EmailGateway
): Router {
  const router = Router();
  const promos = new PromosService(prisma);
  const periods = new ClosedPeriodsService(prisma);
  const integrations = new IntegrationsService(prisma, emailGateway);
  const reports = new EnterpriseReportsService(prisma, emailGateway);

  router.use(requireAuth, requireAdmin);

  // Promos Admin
  router.get("/promos", async (_req, res, next) => {
    try {
      sendSuccess(res, await promos.listPromos(false), "OK", 200);
    } catch (err) {
      next(err);
    }
  });
  router.post("/promos", validate({ body: createPromoSchema }), async (req, res, next) => {
    try {
      const { body } = getValidated<z.infer<typeof createPromoSchema>>(res);
      sendSuccess(res, await promos.createPromo(req.user!.id, body), "Promo dibuat", 201);
    } catch (err) {
      next(err);
    }
  });
  router.patch(
    "/promos/:id/toggle",
    validate({ params: idParamSchema, body: togglePromoSchema }),
    async (req, res, next) => {
      try {
        const { params, body } = getValidated<z.infer<typeof togglePromoSchema>, unknown, { id: number }>(res);
        sendSuccess(res, await promos.togglePromo(req.user!.id, params.id, body.isActive), "Status promo diperbarui", 200);
      } catch (err) {
        next(err);
      }
    }
  );

  // Closed Periods
  router.get("/periods", async (_req, res, next) => {
    try {
      sendSuccess(res, await periods.listPeriods(), "OK", 200);
    } catch (err) {
      next(err);
    }
  });
  router.post("/periods/close", validate({ body: closePeriodSchema }), async (req, res, next) => {
    try {
      const { body } = getValidated<z.infer<typeof closePeriodSchema>>(res);
      sendSuccess(res, await periods.closePeriod(req.user!.id, body.periodMonth), "Periode ditutup", 200);
    } catch (err) {
      next(err);
    }
  });
  router.post("/periods/reopen", validate({ body: reopenPeriodSchema }), async (req, res, next) => {
    try {
      const { body } = getValidated<z.infer<typeof reopenPeriodSchema>>(res);
      sendSuccess(
        res,
        await periods.reopenPeriod(req.user!.id, body.periodMonth, body.reason),
        "Periode dibuka kembali",
        200
      );
    } catch (err) {
      next(err);
    }
  });

  // Reservation Approvals (Maker-Checker)
  router.get("/approvals", async (_req, res, next) => {
    try {
      const rows = await prisma.reservationApproval.findMany({
        orderBy: [{ createdAt: "desc" }],
        take: 100,
      });
      sendSuccess(res, rows, "OK", 200);
    } catch (err) {
      next(err);
    }
  });
  router.post(
    "/approvals/:id/decide",
    validate({ params: idParamSchema, body: decideApprovalSchema }),
    async (req, res, next) => {
      try {
        const { params, body } = getValidated<z.infer<typeof decideApprovalSchema>, unknown, { id: number }>(res);
        const approval = await prisma.reservationApproval.findUnique({ where: { id: params.id } });
        if (!approval) throw new AppError(404, "Permintaan persetujuan tidak ditemukan");
        if (approval.status !== "pending") throw new AppError(400, "Permintaan persetujuan sudah diproses");
        if (approval.requestedById === req.user!.id) {
          throw new AppError(403, "Pembuat pengajuan tidak dapat menyetujui pengajuannya sendiri (Maker-Checker)");
        }

        const updated = await prisma.reservationApproval.update({
          where: { id: params.id },
          data: {
            status: body.decision,
            approvedById: req.user!.id,
            decisionNote: body.decisionNote ?? null,
            decidedAt: new Date(),
          },
        });

        if (body.decision === "approved" && approval.actionType === "cancel_paid_or_locked") {
          await prisma.reservation.update({
            where: { id: approval.reservationId },
            data: { status: "cancelled" },
          });
        }

        await recordAuditLog(prisma, {
          actorId: req.user!.id,
          tableName: "reservation_approvals",
          recordId: approval.id,
          action: "ACTION",
          newData: { decision: body.decision, actionType: approval.actionType },
        });
        await sendUserNotification(prisma, {
          userId: approval.requestedById,
          category: "booking",
          title: `Persetujuan Reservasi ${body.decision === "approved" ? "Disetujui" : "Ditolak"}`,
          message: `Pengajuan ${approval.actionType} untuk reservasi #${approval.reservationId} telah ${body.decision}.`,
        });

        sendSuccess(res, updated, "Keputusan persetujuan disimpan", 200);
      } catch (err) {
        next(err);
      }
    }
  );

  // Outbound Webhooks & Email Queue
  router.get("/webhooks", async (_req, res, next) => {
    try {
      sendSuccess(res, await integrations.listWebhooks(), "OK", 200);
    } catch (err) {
      next(err);
    }
  });
  router.post("/webhooks", validate({ body: createWebhookSchema }), async (req, res, next) => {
    try {
      const { body } = getValidated<z.infer<typeof createWebhookSchema>>(res);
      sendSuccess(res, await integrations.createWebhook(req.user!.id, body), "Webhook terdaftar", 201);
    } catch (err) {
      next(err);
    }
  });
  router.delete("/webhooks/:id", validate({ params: idParamSchema }), async (_req, res, next) => {
    try {
      const { params } = getValidated<unknown, unknown, { id: number }>(res);
      sendSuccess(res, await integrations.deleteWebhook(params.id), "Webhook dihapus", 200);
    } catch (err) {
      next(err);
    }
  });
  router.post("/webhooks/retry", async (_req, res, next) => {
    try {
      sendSuccess(res, await integrations.retryFailedDeliveries(), "Retry webhook selesai", 200);
    } catch (err) {
      next(err);
    }
  });

  router.get("/email-queue", async (_req, res, next) => {
    try {
      sendSuccess(res, await integrations.listEmailQueue(), "OK", 200);
    } catch (err) {
      next(err);
    }
  });
  router.post("/email-queue/process", async (_req, res, next) => {
    try {
      sendSuccess(res, await integrations.processEmailQueue(), "Antrean email diproses", 200);
    } catch (err) {
      next(err);
    }
  });

  // Enterprise Analytics
  router.get("/reports/comparison", validate({ query: comparisonQuerySchema }), async (_req, res, next) => {
    try {
      const { query } = getValidated<unknown, z.infer<typeof comparisonQuerySchema>>(res);
      sendSuccess(res, await reports.comparePeriods(query), "OK", 200);
    } catch (err) {
      next(err);
    }
  });
  router.get("/reports/crosstab", validate({ query: crosstabQuerySchema }), async (_req, res, next) => {
    try {
      const { query } = getValidated<unknown, z.infer<typeof crosstabQuerySchema>>(res);
      sendSuccess(res, await reports.getRoomMonthlyCrossTab(query.year), "OK", 200);
    } catch (err) {
      next(err);
    }
  });
  router.get("/reports/trends", validate({ query: trendsQuerySchema }), async (_req, res, next) => {
    try {
      const { query } = getValidated<unknown, z.infer<typeof trendsQuerySchema>>(res);
      sendSuccess(res, await reports.refreshAndGetRevenueTrends(query.days), "OK", 200);
    } catch (err) {
      next(err);
    }
  });
  router.post("/reports/refresh-summary", async (_req, res, next) => {
    try {
      sendSuccess(res, await reports.refreshAndGetRevenueTrends(30), "Summary harian diperbarui", 200);
    } catch (err) {
      next(err);
    }
  });
  router.post("/reports/query", validate({ body: dynamicQuerySchema }), async (_req, res, next) => {
    try {
      const { body } = getValidated<z.infer<typeof dynamicQuerySchema>>(res);
      sendSuccess(res, await reports.runDynamicQuery(body), "OK", 200);
    } catch (err) {
      next(err);
    }
  });
  router.post("/reports/scheduled-email", validate({ body: scheduledReportSchema }), async (req, res, next) => {
    try {
      const { body } = getValidated<z.infer<typeof scheduledReportSchema>>(res);
      const target = body.recipientEmail ?? req.user!.email;
      sendSuccess(res, await reports.dispatchScheduledSummaryEmail(target), "Laporan terjadwal dikirim", 200);
    } catch (err) {
      next(err);
    }
  });

  return router;
}
