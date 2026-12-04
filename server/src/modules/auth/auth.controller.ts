import type { NextFunction, Request, Response } from "express";
import { AppError } from "../../middlewares/error.middleware";
import { getValidated } from "../../middlewares/validate.middleware";
import { sendSuccess } from "../../utils/response";
import type { LoginInput, RegisterInput, UpdateMeInput } from "./auth.schema";
import type { AuthService } from "./auth.service";

export class AuthController {
  constructor(private readonly authService: AuthService) {}

  register = async (
    _req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const { body } = getValidated<RegisterInput>(res);
      const result = await this.authService.register(body);
      sendSuccess(res, result, "Registrasi berhasil", 201);
    } catch (err) {
      next(err);
    }
  };

  login = async (
    _req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const { body } = getValidated<LoginInput>(res);
      const result = await this.authService.login(body);
      sendSuccess(res, result, "Login berhasil", 200);
    } catch (err) {
      next(err);
    }
  };

  me = async (
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      if (!req.user) {
        throw new AppError(401, "Autentikasi diperlukan");
      }
      const user = await this.authService.getMe(req.user.id);
      sendSuccess(res, user, "OK", 200);
    } catch (err) {
      next(err);
    }
  };

  updateMe = async (
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      if (!req.user) {
        throw new AppError(401, "Autentikasi diperlukan");
      }
      const { body } = getValidated<UpdateMeInput>(res);
      const updated = await this.authService.updateMe(req.user.id, body);
      sendSuccess(res, updated, "Profil diperbarui", 200);
    } catch (err) {
      next(err);
    }
  };
}
