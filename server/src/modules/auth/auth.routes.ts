import type { PrismaClient } from "@prisma/client";
import { Router, type Request, type Response } from "express";
import rateLimit from "express-rate-limit";
import type { EmailGateway } from "../../config/email";
import { env } from "../../config/env";
import { optionalAuth, requireAuth } from "../../middlewares/auth.middleware";
import { validate } from "../../middlewares/validate.middleware";
import { AuthController } from "./auth.controller";
import {
  changePasswordSchema,
  consentSchema,
  deletionRequestSchema,
  forgotPasswordSchema,
  googleLoginSchema,
  loginSchema,
  magicLinkVerifySchema,
  registerSchema,
  resetPasswordSchema,
  sessionIdParamSchema,
  twoFactorVerifySchema,
  updateMeSchema,
  verifyResetTokenQuerySchema,
} from "./auth.schema";
import { AuthService, type GoogleOAuthGateway } from "./auth.service";

export function createAuthRouter(
  prisma: PrismaClient,
  emailGateway?: EmailGateway,
  googleGateway?: GoogleOAuthGateway
): Router {
  const router = Router();
  const authService = new AuthService(prisma, emailGateway, googleGateway);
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
        message: "Terlalu banyak permintaan autentikasi, coba lagi nanti",
      });
    },
  });

  router.post("/register", validate({ body: registerSchema }), authController.register);
  router.post("/login", validate({ body: loginSchema }), authController.login);
  router.post("/google", validate({ body: googleLoginSchema }), authController.googleLogin);
  router.post("/2fa/verify-login", validate({ body: twoFactorVerifySchema }), authController.verifyTwoFactorLogin);
  router.post("/2fa/enable", requireAuth, authController.enableTwoFactor);
  router.post("/2fa/disable", requireAuth, authController.disableTwoFactor);

  router.get("/me", requireAuth, authController.me);
  router.patch("/me", requireAuth, validate({ body: updateMeSchema }), authController.updateMe);
  router.post("/change-password", requireAuth, validate({ body: changePasswordSchema }), authController.changePassword);

  router.get("/login-history", requireAuth, authController.loginHistory);
  router.get("/sessions", requireAuth, authController.listSessions);
  router.post("/sessions/:id/revoke", requireAuth, validate({ params: sessionIdParamSchema }), authController.revokeSession);
  router.post("/logout-all", requireAuth, authController.logoutAllDevices);

  router.post("/magic-link/request", resetRateLimiter, validate({ body: forgotPasswordSchema }), authController.requestMagicLink);
  router.post("/magic-link/verify", validate({ body: magicLinkVerifySchema }), authController.verifyMagicLink);

  router.post("/verify-email/resend", resetRateLimiter, validate({ body: forgotPasswordSchema }), authController.resendVerificationEmail);
  router.get("/verify-email/confirm", validate({ query: verifyResetTokenQuerySchema }), authController.confirmEmailVerification);

  router.get("/csrf-token", optionalAuth, authController.issueCsrfToken);
  router.post("/privacy/consent", requireAuth, validate({ body: consentSchema }), authController.recordConsent);
  router.get("/privacy/export", requireAuth, authController.exportPersonalData);
  router.post("/privacy/delete-request", requireAuth, validate({ body: deletionRequestSchema }), authController.requestDataDeletion);

  router.post("/forgot-password", resetRateLimiter, validate({ body: forgotPasswordSchema }), authController.forgotPassword);
  router.get("/reset-password/verify", validate({ query: verifyResetTokenQuerySchema }), authController.verifyResetToken);
  router.post("/reset-password", resetRateLimiter, validate({ body: resetPasswordSchema }), authController.resetPassword);

  return router;
}
