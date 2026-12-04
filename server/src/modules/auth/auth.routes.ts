import type { PrismaClient } from "@prisma/client";
import { Router } from "express";
import { requireAuth } from "../../middlewares/auth.middleware";
import { validate } from "../../middlewares/validate.middleware";
import { AuthController } from "./auth.controller";
import { loginSchema, registerSchema, updateMeSchema } from "./auth.schema";
import { AuthService } from "./auth.service";

export function createAuthRouter(prisma: PrismaClient): Router {
  const router = Router();
  const authService = new AuthService(prisma);
  const authController = new AuthController(authService);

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

  return router;
}
