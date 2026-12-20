import type { PrismaClient } from "@prisma/client";
import { Router, type NextFunction, type Request, type Response } from "express";
import { z } from "zod";
import { requireAdmin, requireAuth } from "../../middlewares/auth.middleware";
import { getValidated, validate } from "../../middlewares/validate.middleware";
import { sendSuccess } from "../../utils/response";
import { AuditService } from "./audit.service";

const logsQuerySchema = z.object({
  tableName: z.string().trim().optional(),
  actorId: z.coerce.number().int().positive().optional(),
  recordId: z.string().trim().optional(),
  from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  limit: z.coerce.number().int().positive().max(200).optional(),
});

const bookingParamSchema = z.object({
  bookingCode: z.string().trim().min(3).max(40),
});

export function createAuditRouter(prisma: PrismaClient): Router {
  const router = Router();
  const service = new AuditService(prisma);

  router.get("/my-activities", requireAuth, async (req: Request, res: Response, next: NextFunction) => {
    try {
      sendSuccess(res, await service.listActivityLogs(req.user!.id, 50), "OK", 200);
    } catch (err) {
      next(err);
    }
  });

  router.use(requireAuth, requireAdmin);

  router.get("/logs", validate({ query: logsQuerySchema }), async (_req, res, next) => {
    try {
      const { query } = getValidated<unknown, z.infer<typeof logsQuerySchema>>(res);
      sendSuccess(res, await service.listAuditLogs(query), "OK", 200);
    } catch (err) {
      next(err);
    }
  });

  router.get("/verify-chain", async (_req, res, next) => {
    try {
      sendSuccess(res, await service.verifyHashChain(), "OK", 200);
    } catch (err) {
      next(err);
    }
  });

  router.get("/errors", async (_req, res, next) => {
    try {
      sendSuccess(res, await service.listErrorLogs(), "OK", 200);
    } catch (err) {
      next(err);
    }
  });

  router.get("/activities", async (_req, res, next) => {
    try {
      sendSuccess(res, await service.listActivityLogs(), "OK", 200);
    } catch (err) {
      next(err);
    }
  });

  router.get("/suspicious", async (_req, res, next) => {
    try {
      sendSuccess(res, await service.detectSuspiciousActivity(), "OK", 200);
    } catch (err) {
      next(err);
    }
  });

  router.get(
    "/timeline/:bookingCode",
    validate({ params: bookingParamSchema }),
    async (_req, res, next) => {
      try {
        const { params } = getValidated<unknown, unknown, { bookingCode: string }>(res);
        sendSuccess(res, await service.getDocumentTimeline(params.bookingCode), "OK", 200);
      } catch (err) {
        next(err);
      }
    }
  );

  return router;
}
