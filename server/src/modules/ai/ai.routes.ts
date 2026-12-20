import type { PrismaClient } from "@prisma/client";
import { Router, type NextFunction, type Request, type Response } from "express";
import rateLimit from "express-rate-limit";
import { z } from "zod";
import { env } from "../../config/env";
import type { AiGateway } from "../../config/gemini";
import { optionalAuth, requireAdmin, requireAuth } from "../../middlewares/auth.middleware";
import { getValidated, validate } from "../../middlewares/validate.middleware";
import { sendSuccess } from "../../utils/response";
import { AiController } from "./ai.controller";
import { AiEnterpriseService } from "./ai-enterprise.service";
import { chatRequestSchema, sessionParamSchema } from "./ai.schema";
import { AiService } from "./ai.service";

const semanticQuerySchema = z.object({ q: z.string().trim().min(1).max(200) });
const summaryQuerySchema = z.object({ periodKey: z.string().trim().min(4).max(40).default("2026-12") });
const flagSummarySchema = z.object({
  periodKey: z.string().trim().min(4).max(40),
  note: z.string().trim().min(3).max(400),
});
const updateQuotaSchema = z.object({ dailyLimit: z.coerce.number().int().min(1).max(1000) });
const userIdParamSchema = z.object({ userId: z.coerce.number().int().positive() });
const nlQuerySchema = z.object({ question: z.string().trim().min(3).max(300) });

export function createAiRouter(prisma: PrismaClient, ai: AiGateway): Router {
  const router = Router();
  const service = new AiService(prisma, ai);
  const controller = new AiController(service);
  const enterprise = new AiEnterpriseService(prisma);

  const aiRateLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 30,
    standardHeaders: true,
    legacyHeaders: false,
    skip: () => env.NODE_ENV === "test",
    handler: (_req: Request, res: Response) => {
      res.status(429).json({
        success: false,
        message: "Terlalu banyak pesan ke Asisten AI, coba sebentar lagi",
      });
    },
  });

  router.post(
    "/chat",
    aiRateLimiter,
    optionalAuth,
    validate({ body: chatRequestSchema }),
    controller.chat
  );

  router.get(
    "/sessions/:guestToken",
    optionalAuth,
    validate({ params: sessionParamSchema }),
    controller.getSession
  );

  router.get(
    "/semantic-search",
    validate({ query: semanticQuerySchema }),
    async (_req: Request, res: Response, next: NextFunction) => {
      try {
        const { query } = getValidated<unknown, z.infer<typeof semanticQuerySchema>>(res);
        sendSuccess(res, await enterprise.semanticSearch(query.q), "OK", 200);
      } catch (err) {
        next(err);
      }
    }
  );

  router.get(
    "/logs",
    requireAuth,
    requireAdmin,
    async (_req: Request, res: Response, next: NextFunction) => {
      try {
        sendSuccess(res, await enterprise.listLogsAndQuotas(), "OK", 200);
      } catch (err) {
        next(err);
      }
    }
  );

  router.patch(
    "/quotas/:userId",
    requireAuth,
    requireAdmin,
    validate({ params: userIdParamSchema, body: updateQuotaSchema }),
    async (_req: Request, res: Response, next: NextFunction) => {
      try {
        const { params, body } = getValidated<z.infer<typeof updateQuotaSchema>, unknown, { userId: number }>(res);
        sendSuccess(
          res,
          await enterprise.updateUserQuota(params.userId, body.dailyLimit),
          "Kuota AI diperbarui",
          200
        );
      } catch (err) {
        next(err);
      }
    }
  );

  router.get(
    "/summary",
    requireAuth,
    requireAdmin,
    validate({ query: summaryQuerySchema }),
    async (_req: Request, res: Response, next: NextFunction) => {
      try {
        const { query } = getValidated<unknown, z.infer<typeof summaryQuerySchema>>(res);
        sendSuccess(res, await enterprise.getOrCreateCachedSummary(query.periodKey), "OK", 200);
      } catch (err) {
        next(err);
      }
    }
  );

  router.post(
    "/summary/flag",
    requireAuth,
    validate({ body: flagSummarySchema }),
    async (_req: Request, res: Response, next: NextFunction) => {
      try {
        const { body } = getValidated<z.infer<typeof flagSummarySchema>>(res);
        sendSuccess(
          res,
          await enterprise.flagReportSummary(body.periodKey, body.note),
          "Laporan AI ditandai untuk evaluasi",
          200
        );
      } catch (err) {
        next(err);
      }
    }
  );

  router.post(
    "/nl-analytics",
    requireAuth,
    requireAdmin,
    validate({ body: nlQuerySchema }),
    async (_req: Request, res: Response, next: NextFunction) => {
      try {
        const { body } = getValidated<z.infer<typeof nlQuerySchema>>(res);
        sendSuccess(res, await enterprise.runReadOnlyNlAnalytics(body.question), "OK", 200);
      } catch (err) {
        next(err);
      }
    }
  );

  router.post(
    "/evaluate",
    requireAuth,
    requireAdmin,
    async (_req: Request, res: Response, next: NextFunction) => {
      try {
        sendSuccess(res, await enterprise.runEvaluationSuite(ai), "Evaluasi AI selesai", 200);
      } catch (err) {
        next(err);
      }
    }
  );

  return router;
}
