import type { PrismaClient } from "@prisma/client";
import cors from "cors";
import express, { type Application, type Request, type Response } from "express";
import rateLimit from "express-rate-limit";
import helmet from "helmet";
import { createEmailGateway, type EmailGateway } from "./config/email";
import { env, getClientOrigins } from "./config/env";
import { createGeminiGateway, type AiGateway } from "./config/gemini";
import {
  createMidtransGateway,
  type MidtransGateway,
} from "./config/midtrans";
import { getPrisma } from "./config/prisma";
import {
  createSupabaseStorageGateway,
  type StorageGateway,
} from "./config/supabase";
import {
  errorHandler,
  notFoundHandler,
} from "./middlewares/error.middleware";
import { createAdminRouter } from "./modules/admin/admin.routes";
import { createAiRouter } from "./modules/ai/ai.routes";
import { createAuthRouter } from "./modules/auth/auth.routes";
import { createFacilitiesRouter } from "./modules/facilities/facilities.routes";
import { createHostelRouter } from "./modules/hostel/hostel.routes";
import { createPaymentsRouter } from "./modules/payments/payments.routes";
import { createReservationsRouter } from "./modules/reservations/reservations.routes";
import { createReviewsRouter } from "./modules/reviews/reviews.routes";
import { createRoomsRouter } from "./modules/rooms/rooms.routes";
import { sendSuccess } from "./utils/response";

export function createApp(
  prismaClient?: PrismaClient,
  midtransGateway?: MidtransGateway,
  storageGateway?: StorageGateway,
  aiGateway?: AiGateway,
  emailGateway?: EmailGateway
): Application {
  const prisma = prismaClient ?? getPrisma();
  const midtrans = midtransGateway ?? createMidtransGateway();
  const storage = storageGateway ?? createSupabaseStorageGateway();
  const ai = aiGateway ?? createGeminiGateway();
  const email = emailGateway ?? createEmailGateway();
  const app = express();

  app.set("trust proxy", 1);
  app.use(helmet());
  app.use(
    cors({
      origin: getClientOrigins(),
      credentials: true,
    })
  );
  app.use(express.json({ limit: "1mb" }));

  const authRateLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 100,
    standardHeaders: true,
    legacyHeaders: false,
    skip: () => env.NODE_ENV === "test",
    handler: (_req: Request, res: Response) => {
      res.status(429).json({
        success: false,
        message: "Terlalu banyak permintaan, silakan coba lagi nanti",
      });
    },
  });

  app.get("/", (_req: Request, res: Response) => {
    sendSuccess(
      res,
      {
        status: "ok",
        service: "hostelia-api",
        health: "/api/health",
      },
      "HOSTELIA API",
      200
    );
  });

  app.get("/api/health", (_req: Request, res: Response) => {
    sendSuccess(
      res,
      {
        status: "ok",
        timestamp: new Date().toISOString(),
      },
      "OK",
      200
    );
  });

  app.use("/api/auth", authRateLimiter, createAuthRouter(prisma, email));
  app.use("/api/rooms", createRoomsRouter(prisma));
  app.use("/api/facilities", createFacilitiesRouter(prisma));
  app.use("/api/hostel", createHostelRouter(prisma));
  app.use("/api/reservations", createReservationsRouter(prisma, midtrans, email));
  app.use("/api/reviews", createReviewsRouter(prisma));
  app.use("/api/payments", createPaymentsRouter(prisma, midtrans, email));
  app.use("/api/admin", createAdminRouter(prisma, storage));
  app.use("/api/ai", createAiRouter(prisma, ai));

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}

const app = createApp();

export default app;
