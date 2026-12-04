import type { PrismaClient } from "@prisma/client";
import { Router, type Request, type Response } from "express";
import rateLimit from "express-rate-limit";
import { env } from "../../config/env";
import type { AiGateway } from "../../config/gemini";
import { optionalAuth } from "../../middlewares/auth.middleware";
import { validate } from "../../middlewares/validate.middleware";
import { AiController } from "./ai.controller";
import { chatRequestSchema, sessionParamSchema } from "./ai.schema";
import { AiService } from "./ai.service";

export function createAiRouter(prisma: PrismaClient, ai: AiGateway): Router {
  const router = Router();
  const service = new AiService(prisma, ai);
  const controller = new AiController(service);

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

  return router;
}
