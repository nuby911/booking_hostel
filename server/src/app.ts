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
import {
  activityLogger,
  authenticateApiKey,
  verifyCsrfMiddleware,
} from "./middlewares/security.middleware";
import { createAdminRouter } from "./modules/admin/admin.routes";
import { createAiRouter } from "./modules/ai/ai.routes";
import { createAuditRouter } from "./modules/audit/audit.routes";
import { createAuthRouter } from "./modules/auth/auth.routes";
import type { GoogleOAuthGateway } from "./modules/auth/auth.service";
import {
  createApiKeysRouter,
  createEnterpriseAdminRouter,
  createPromosRouter,
} from "./modules/enterprise/enterprise.routes";
import { createFacilitiesRouter } from "./modules/facilities/facilities.routes";
import { createHostelRouter } from "./modules/hostel/hostel.routes";
import {
  createInfraAdminRouter,
  createInfraPublicRouter,
} from "./modules/infra/infra.routes";
import { createNotificationsRouter } from "./modules/notifications/notifications.routes";
import { createPaymentsRouter } from "./modules/payments/payments.routes";
import { createRbacRouter } from "./modules/rbac/rbac.routes";
import { createReservationsRouter } from "./modules/reservations/reservations.routes";
import { createReviewsRouter } from "./modules/reviews/reviews.routes";
import { createRoomsRouter } from "./modules/rooms/rooms.routes";
import { sendSuccess } from "./utils/response";

export function createApp(
  prismaClient?: PrismaClient,
  midtransGateway?: MidtransGateway,
  storageGateway?: StorageGateway,
  aiGateway?: AiGateway,
  emailGateway?: EmailGateway,
  googleGateway?: GoogleOAuthGateway
): Application {
  const prisma = prismaClient ?? getPrisma();
  const midtrans = midtransGateway ?? createMidtransGateway();
  const storage = storageGateway ?? createSupabaseStorageGateway();
  const ai = aiGateway ?? createGeminiGateway();
  const email = emailGateway ?? createEmailGateway();
  const app = express();

  app.locals.prisma = prisma;

  app.set("trust proxy", 1);
  app.use(helmet());
  app.use(
    cors({
      origin: getClientOrigins(),
      credentials: true,
    })
  );
  app.use(express.json({ limit: "1mb" }));
  app.use(authenticateApiKey);
  app.use(verifyCsrfMiddleware);
  app.use(activityLogger);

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

  const mountApiRoutes = (basePrefix: string, apiVersion: string) => {
    const setVersionHeader = (
      _req: Request,
      res: Response,
      next: express.NextFunction
    ) => {
      res.setHeader("X-API-Version", apiVersion);
      next();
    };

    const authRouter = createAuthRouter(prisma, email, googleGateway);
    const apiKeysRouter = createApiKeysRouter(prisma);
    const promosRouter = createPromosRouter(prisma);
    const enterpriseAdminRouter = createEnterpriseAdminRouter(prisma, email);
    const notificationsRouter = createNotificationsRouter(prisma);
    const infraPublicRouter = createInfraPublicRouter(prisma);
    const infraAdminRouter = createInfraAdminRouter(prisma);
    const rbacRouter = createRbacRouter(prisma);
    const auditRouter = createAuditRouter(prisma);
    const roomsRouter = createRoomsRouter(prisma);
    const facilitiesRouter = createFacilitiesRouter(prisma);
    const hostelRouter = createHostelRouter(prisma);
    const reservationsRouter = createReservationsRouter(prisma, midtrans, email);
    const reviewsRouter = createReviewsRouter(prisma);
    const paymentsRouter = createPaymentsRouter(prisma, midtrans, email);
    const adminRouter = createAdminRouter(prisma, storage);
    const aiRouter = createAiRouter(prisma, ai);

    app.use(`${basePrefix}/auth/api-keys`, setVersionHeader, apiKeysRouter);
    app.use(`${basePrefix}/auth`, setVersionHeader, authRateLimiter, authRouter);
    app.use(`${basePrefix}/promos`, setVersionHeader, promosRouter);
    app.use(`${basePrefix}/rbac`, setVersionHeader, rbacRouter);
    app.use(`${basePrefix}/admin/rbac`, setVersionHeader, rbacRouter);
    app.use(`${basePrefix}/audit`, setVersionHeader, auditRouter);
    app.use(`${basePrefix}/admin/audit`, setVersionHeader, auditRouter);
    app.use(`${basePrefix}/rooms`, setVersionHeader, roomsRouter);
    app.use(`${basePrefix}/facilities`, setVersionHeader, facilitiesRouter);
    app.use(`${basePrefix}/hostel`, setVersionHeader, hostelRouter);
    app.use(`${basePrefix}/reservations`, setVersionHeader, reservationsRouter);
    app.use(`${basePrefix}/reviews`, setVersionHeader, reviewsRouter);
    app.use(`${basePrefix}/payments`, setVersionHeader, paymentsRouter);
    app.use(`${basePrefix}/notifications`, setVersionHeader, notificationsRouter);
    app.use(`${basePrefix}/admin/system`, setVersionHeader, infraAdminRouter);
    app.use(`${basePrefix}/admin`, setVersionHeader, adminRouter, enterpriseAdminRouter);
    app.use(`${basePrefix}/ai`, setVersionHeader, aiRouter);
    app.use(`${basePrefix}`, setVersionHeader, infraPublicRouter);
  };

  mountApiRoutes("/api", "v1");
  mountApiRoutes("/api/v1", "v1");
  mountApiRoutes("/api/v2", "v2");

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}

const app = createApp();

export default app;
