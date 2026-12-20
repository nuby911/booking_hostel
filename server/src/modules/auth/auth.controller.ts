import crypto from "node:crypto";
import type { NextFunction, Request, Response } from "express";
import { env } from "../../config/env";
import { AppError } from "../../middlewares/error.middleware";
import { getValidated } from "../../middlewares/validate.middleware";
import { sendSuccess } from "../../utils/response";
import { sha256Hex } from "../../utils/security";
import type {
  ChangePasswordInput,
  ForgotPasswordInput,
  GoogleLoginInput,
  LoginInput,
  MagicLinkVerifyInput,
  RegisterInput,
  ResetPasswordInput,
  TwoFactorVerifyInput,
  UpdateMeInput,
  VerifyResetTokenQuery,
} from "./auth.schema";
import type { AuthService, RequestClientMeta } from "./auth.service";

function extractClientMeta(req: Request): RequestClientMeta {
  const forwarded = req.headers["x-forwarded-for"];
  const ip = Array.isArray(forwarded)
    ? forwarded[0]
    : typeof forwarded === "string"
      ? forwarded.split(",")[0]?.trim()
      : req.ip ?? null;
  const ua = req.headers["user-agent"] ?? null;
  return { ipAddress: ip, userAgent: ua };
}

export class AuthController {
  constructor(private readonly authService: AuthService) {}

  register = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { body } = getValidated<RegisterInput>(res);
      const result = await this.authService.register(body, extractClientMeta(req));
      sendSuccess(res, result, "Registrasi berhasil", 201);
    } catch (err) {
      next(err);
    }
  };

  login = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { body } = getValidated<LoginInput>(res);
      const result = await this.authService.login(body, extractClientMeta(req));
      if ("requiresTwoFactor" in result && result.requiresTwoFactor) {
        sendSuccess(res, result, "Verifikasi dua langkah diperlukan", 200);
        return;
      }
      sendSuccess(res, result, "Login berhasil", 200);
    } catch (err) {
      next(err);
    }
  };

  verifyTwoFactorLogin = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { body } = getValidated<TwoFactorVerifyInput>(res);
      const result = await this.authService.verifyTwoFactorLogin(body, extractClientMeta(req));
      sendSuccess(res, result, "Verifikasi dua langkah berhasil", 200);
    } catch (err) {
      next(err);
    }
  };

  enableTwoFactor = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.user) throw new AppError(401, "Autentikasi diperlukan");
      const result = await this.authService.setTwoFactor(req.user.id, true);
      sendSuccess(res, result, "Verifikasi dua langkah diaktifkan", 200);
    } catch (err) {
      next(err);
    }
  };

  disableTwoFactor = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.user) throw new AppError(401, "Autentikasi diperlukan");
      const result = await this.authService.setTwoFactor(req.user.id, false);
      sendSuccess(res, result, "Verifikasi dua langkah dinonaktifkan", 200);
    } catch (err) {
      next(err);
    }
  };

  me = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.user) throw new AppError(401, "Autentikasi diperlukan");
      const user = await this.authService.getMe(req.user.id);
      sendSuccess(res, user, "OK", 200);
    } catch (err) {
      next(err);
    }
  };

  updateMe = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.user) throw new AppError(401, "Autentikasi diperlukan");
      const { body } = getValidated<UpdateMeInput>(res);
      const updated = await this.authService.updateMe(req.user.id, body);
      sendSuccess(res, updated, "Profil diperbarui", 200);
    } catch (err) {
      next(err);
    }
  };

  changePassword = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.user) throw new AppError(401, "Autentikasi diperlukan");
      const { body } = getValidated<ChangePasswordInput>(res);
      const result = await this.authService.changePassword(req.user.id, body, req.user.jti);
      sendSuccess(res, result, "Password berhasil diubah", 200);
    } catch (err) {
      next(err);
    }
  };

  listSessions = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.user) throw new AppError(401, "Autentikasi diperlukan");
      const rows = await this.authService.listSessions(req.user.id, req.user.jti);
      sendSuccess(res, rows, "OK", 200);
    } catch (err) {
      next(err);
    }
  };

  revokeSession = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.user) throw new AppError(401, "Autentikasi diperlukan");
      const { params } = getValidated<unknown, unknown, { id: number }>(res);
      const result = await this.authService.revokeSession(req.user.id, params.id);
      sendSuccess(res, result, "Sesi perangkat dicabut", 200);
    } catch (err) {
      next(err);
    }
  };

  logoutAllDevices = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.user) throw new AppError(401, "Autentikasi diperlukan");
      const result = await this.authService.logoutAllDevices(req.user.id);
      sendSuccess(res, result, "Seluruh sesi berhasil diakhiri", 200);
    } catch (err) {
      next(err);
    }
  };

  loginHistory = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.user) throw new AppError(401, "Autentikasi diperlukan");
      const rows = await this.authService.listMyLoginHistory(req.user.id);
      sendSuccess(res, rows, "OK", 200);
    } catch (err) {
      next(err);
    }
  };

  requestMagicLink = async (_req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { body } = getValidated<ForgotPasswordInput>(res);
      const result = await this.authService.requestMagicLink(body.email);
      sendSuccess(res, result, result.message, 200);
    } catch (err) {
      next(err);
    }
  };

  verifyMagicLink = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { body } = getValidated<MagicLinkVerifyInput>(res);
      const result = await this.authService.verifyMagicLink(body, extractClientMeta(req));
      sendSuccess(res, result, "Login tautan berhasil", 200);
    } catch (err) {
      next(err);
    }
  };

  resendVerificationEmail = async (_req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { body } = getValidated<ForgotPasswordInput>(res);
      const result = await this.authService.resendVerificationEmail(body.email);
      sendSuccess(res, result, "Tautan verifikasi email dikirim", 200);
    } catch (err) {
      next(err);
    }
  };

  confirmEmailVerification = async (_req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { query } = getValidated<unknown, VerifyResetTokenQuery>(res);
      const result = await this.authService.confirmEmailVerification(query.token);
      sendSuccess(res, result, "Email berhasil diverifikasi", 200);
    } catch (err) {
      next(err);
    }
  };

  googleLogin = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { body } = getValidated<GoogleLoginInput>(res);
      const result = await this.authService.loginWithGoogle(body, extractClientMeta(req));
      sendSuccess(res, result, "Login Google berhasil", 200);
    } catch (err) {
      next(err);
    }
  };

  issueCsrfToken = async (req: Request, res: Response): Promise<void> => {
    const nonce = crypto.randomBytes(16).toString("hex");
    const sig = sha256Hex(`${nonce}:${req.user?.jti ?? "anon"}:${env.JWT_SECRET}`).slice(0, 32);
    const csrfToken = `${nonce}.${sig}`;
    res.cookie?.("hostelia_csrf", csrfToken, {
      httpOnly: true,
      sameSite: "lax",
      secure: env.NODE_ENV === "production",
    });
    sendSuccess(res, { csrfToken }, "OK", 200);
  };

  recordConsent = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.user) throw new AppError(401, "Autentikasi diperlukan");
      const { body } = getValidated<{ policyVersion: string }>(res);
      const result = await this.authService.recordPrivacyConsent(req.user.id, body.policyVersion);
      sendSuccess(res, result, "Persetujuan tercatat", 201);
    } catch (err) {
      next(err);
    }
  };

  exportPersonalData = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.user) throw new AppError(401, "Autentikasi diperlukan");
      const data = await this.authService.exportMyPersonalData(req.user.id);
      sendSuccess(res, data, "OK", 200);
    } catch (err) {
      next(err);
    }
  };

  requestDataDeletion = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.user) throw new AppError(401, "Autentikasi diperlukan");
      const { body } = getValidated<{ reason?: string }>(res);
      const result = await this.authService.requestDataDeletion(req.user.id, body.reason);
      sendSuccess(res, result, "Permintaan penghapusan data tercatat", 201);
    } catch (err) {
      next(err);
    }
  };

  forgotPassword = async (_req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { body } = getValidated<ForgotPasswordInput>(res);
      const result = await this.authService.forgotPassword(body);
      sendSuccess(res, result.devResetUrl ? { devResetUrl: result.devResetUrl } : null, result.message, 200);
    } catch (err) {
      next(err);
    }
  };

  verifyResetToken = async (_req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { query } = getValidated<unknown, VerifyResetTokenQuery>(res);
      const result = await this.authService.verifyResetToken(query.token);
      sendSuccess(res, result, "OK", 200);
    } catch (err) {
      next(err);
    }
  };

  resetPassword = async (_req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { body } = getValidated<ResetPasswordInput>(res);
      const result = await this.authService.resetPassword(body);
      sendSuccess(res, result, "Password berhasil diperbarui", 200);
    } catch (err) {
      next(err);
    }
  };
}
