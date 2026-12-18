import type { PrismaClient } from "@prisma/client";
import { Router, type Request, type Response } from "express";
import rateLimit from "express-rate-limit";
import type { EmailGateway } from "../../config/email";
import { env } from "../../config/env";
import { requireAuth } from "../../middlewares/auth.middleware";
import { validate } from "../../middlewares/validate.middleware";
import { AuthController } from "./auth.controller";
import {
  forgotPasswordSchema,
  loginSchema,
  registerSchema,
  resetPasswordSchema,
  updateMeSchema,
  verifyResetTokenQuerySchema,
} from "./auth.schema";
import { AuthService } from "./auth.service";

export function createAuthRouter(
  prisma: PrismaClient,
  emailGateway?: EmailGateway
): Router {
  const router = Router();
  const authService = new AuthService(prisma, emailGateway);
  const authController = new AuthController(authService);

  const resetRateLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 15,
    standardHeaders: true,
    legacyHeaders: false,
    skip: () => env.NODE_ENV === "test",
    handler: (_req: Request, res: Response) => {
      res.status(429).json({
        success: false,
        message: "Terlalu banyak permintaan reset password, coba lagi nanti",
      });
    },
  });

  router.post(
    "/register",
    validate({ body: registerSchema }),
    authController.register
  );

  router.post("/login", validate({ body: loginSchema }), authController.login);

  router.get("/me", requireAuth, authController.me);

  router.patch(
    "/me",
    requireAuth,
    validate({ body: updateMeSchema }),
    authController.updateMe
  );

  router.post(
    "/forgot-password",
    resetRateLimiter,
    validate({ body: forgotPasswordSchema }),
    authController.forgotPassword
  );

  router.get(
    "/reset-password/verify",
    validate({ query: verifyResetTokenQuerySchema }),
    authController.verifyResetToken
  );

  router.post(
    "/reset-password",
    resetRateLimiter,
    validate({ body: resetPasswordSchema }),
    authController.resetPassword
  );

  return router;
}
