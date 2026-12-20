import crypto from "node:crypto";
import type { PrismaClient, UserRole } from "@prisma/client";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import {
  buildPasswordChangedEmail,
  buildPasswordResetEmail,
  createEmailGateway,
  escapeHtml,
  type EmailGateway,
} from "../../config/email";
import { env, getClientOrigins } from "../../config/env";
import { AppError } from "../../middlewares/error.middleware";
import { sendUserNotification } from "../../utils/notifications";
import { recordAuditLog, sha256Hex } from "../../utils/security";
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
} from "./auth.schema";

export interface PublicUserDto {
  id: number;
  name: string;
  email: string;
  phone: string | null;
  role: UserRole;
}

export interface UserProfileDto extends PublicUserDto {
  twoFactorEnabled: boolean;
  emailVerified: boolean;
  createdAt: Date;
}

export interface AuthResponseDto {
  token: string;
  user: PublicUserDto;
  requiresTwoFactor?: false;
}

export interface TwoFactorChallengeDto {
  requiresTwoFactor: true;
  challengeToken: string;
  devOtpCode?: string;
}

export interface RequestClientMeta {
  ipAddress?: string | null;
  userAgent?: string | null;
}

export interface GoogleTokenPayload {
  sub: string;
  email: string;
  name: string;
  emailVerified?: boolean;
}

export interface GoogleOAuthGateway {
  verifyIdToken: (idToken: string) => Promise<GoogleTokenPayload>;
}

const BCRYPT_ROUNDS = 10;
const RESET_TOKEN_TTL_MINUTES = 30;
const MAX_FAILED_LOGIN_ATTEMPTS = 5;
const LOCKOUT_MINUTES = 15;
const FORGOT_PASSWORD_GENERIC_MESSAGE =
  "Jika email terdaftar, tautan reset password telah dikirim.";

function parseExpiresMs(expiresIn: string): number {
  const m = /^(\d+)([smhd])$/.exec(expiresIn.trim());
  if (!m) return 24 * 60 * 60 * 1000;
  const val = Number(m[1]);
  const unit = m[2];
  const mult =
    unit === "s" ? 1000 : unit === "m" ? 60_000 : unit === "h" ? 3_600_000 : 86_400_000;
  return val * mult;
}

function signAuthToken(
  user: { id: number; email: string; role: UserRole },
  jti?: string
): string {
  return jwt.sign(
    {
      sub: user.id,
      email: user.email,
      role: user.role,
      ...(jti ? { jti } : {}),
    },
    env.JWT_SECRET,
    {
      algorithm: "HS256",
      expiresIn: env.JWT_EXPIRES_IN as jwt.SignOptions["expiresIn"],
    }
  );
}

export function createDefaultGoogleOAuthGateway(): GoogleOAuthGateway {
  return {
    async verifyIdToken(idToken: string): Promise<GoogleTokenPayload> {
      const url = `https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(idToken)}`;
      const res = await fetch(url);
      if (!res.ok) {
        throw new AppError(401, "Autentikasi Google gagal atau dibatalkan");
      }
      const data = (await res.json()) as {
        aud?: string;
        sub?: string;
        email?: string;
        name?: string;
        email_verified?: string | boolean;
      };
      if (env.GOOGLE_CLIENT_ID && data.aud !== env.GOOGLE_CLIENT_ID) {
        throw new AppError(401, "Client ID Google tidak cocok");
      }
      if (!data.sub || !data.email) {
        throw new AppError(401, "Payload akun Google tidak lengkap");
      }
      return {
        sub: data.sub,
        email: data.email.toLowerCase(),
        name: data.name ?? data.email.split("@")[0],
        emailVerified: data.email_verified === true || data.email_verified === "true",
      };
    },
  };
}

export class AuthService {
  constructor(
    private readonly prisma: PrismaClient,
    private readonly emailGateway: EmailGateway = createEmailGateway(),
    private readonly googleGateway: GoogleOAuthGateway = createDefaultGoogleOAuthGateway()
  ) {}

  private async issueSessionAndToken(
    user: PublicUserDto,
    meta?: RequestClientMeta & { deviceName?: string }
  ): Promise<AuthResponseDto> {
    const jti = crypto.randomBytes(16).toString("hex");
    const expiresAt = new Date(Date.now() + parseExpiresMs(env.JWT_EXPIRES_IN));
    const deviceName =
      meta?.deviceName?.trim() ||
      (meta?.userAgent ? meta.userAgent.slice(0, 80) : "Browser Web");

    // Detect unseen device/user-agent for security notification
    const priorSessions = await this.prisma.userSession.findMany({
      where: { userId: user.id },
      take: 20,
    });
    const knownDevice =
      priorSessions.length === 0 ||
      priorSessions.some(
        (s) =>
          (s.userAgent ?? "") === (meta?.userAgent ?? "") &&
          (s.ipAddress ?? "") === (meta?.ipAddress ?? "")
      );

    await this.prisma.userSession.create({
      data: {
        userId: user.id,
        jti,
        deviceName,
        ipAddress: meta?.ipAddress ?? null,
        userAgent: meta?.userAgent?.slice(0, 255) ?? null,
        isTrusted: true,
        expiresAt,
      },
    });

    if (!knownDevice) {
      await sendUserNotification(this.prisma, {
        userId: user.id,
        category: "security",
        title: "Login Perangkat Baru",
        message: `Akun Anda baru saja masuk dari perangkat ${deviceName}. Jika bukan Anda, cabut sesi dari Pengaturan Profil.`,
      });
    }

    const token = signAuthToken(user, jti);
    return { token, user };
  }

  private async logLoginAttempt(input: {
    userId?: number | null;
    email: string;
    meta?: RequestClientMeta;
    success: boolean;
    reason?: string;
  }) {
    try {
      await this.prisma.loginHistory.create({
        data: {
          userId: input.userId ?? null,
          email: input.email,
          ipAddress: input.meta?.ipAddress ?? null,
          userAgent: input.meta?.userAgent?.slice(0, 255) ?? null,
          success: input.success,
          reason: input.reason ?? null,
        },
      });
    } catch {
      // Login history should never crash primary auth path
    }
  }

  async register(
    input: RegisterInput,
    meta?: RequestClientMeta
  ): Promise<AuthResponseDto & { devVerifyToken?: string }> {
    const existing = await this.prisma.user.findUnique({
      where: { email: input.email },
      select: { id: true },
    });

    if (existing) {
      throw new AppError(409, "Email sudah terdaftar");
    }

    const passwordHash = await bcrypt.hash(input.password, BCRYPT_ROUNDS);
    const mustVerifyEmail =
      Boolean(input.requireEmailVerification) || env.REQUIRE_EMAIL_VERIFICATION;
    const now = new Date();

    const user = await this.prisma.user.create({
      data: {
        name: input.name,
        email: input.email,
        phone: input.phone ?? null,
        passwordHash,
        role: "guest",
        emailVerified: !mustVerifyEmail,
        consentVersion: input.consentVersion ?? "v1.0-2026",
        consentAcceptedAt: now,
      },
      select: {
        id: true,
        name: true,
        email: true,
        phone: true,
        role: true,
      },
    });

    await this.prisma.privacyConsent.create({
      data: {
        userId: user.id,
        policyVersion: input.consentVersion ?? "v1.0-2026",
      },
    });

    let devVerifyToken: string | undefined;
    if (mustVerifyEmail) {
      const raw = crypto.randomBytes(24).toString("hex");
      await this.prisma.verificationToken.create({
        data: {
          userId: user.id,
          type: "email_verify",
          tokenHash: sha256Hex(raw),
          expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
        },
      });
      await this.sendVerificationEmail(user.email, user.name, raw);
      if (env.NODE_ENV !== "production") devVerifyToken = raw;
    }

    const session = await this.issueSessionAndToken(user, meta);
    return {
      ...session,
      ...(devVerifyToken ? { devVerifyToken } : {}),
    };
  }

  async login(
    input: LoginInput,
    meta?: RequestClientMeta
  ): Promise<AuthResponseDto | TwoFactorChallengeDto> {
    const user = await this.prisma.user.findUnique({
      where: { email: input.email },
      select: {
        id: true,
        name: true,
        email: true,
        phone: true,
        role: true,
        passwordHash: true,
        isActive: true,
        deactivatedReason: true,
        emailVerified: true,
        failedLoginAttempts: true,
        lockedUntil: true,
        twoFactorEnabled: true,
        deletedAt: true,
        anonymizedAt: true,
      },
    });

    if (!user || user.deletedAt || user.anonymizedAt) {
      await this.logLoginAttempt({
        email: input.email,
        meta,
        success: false,
        reason: "Akun tidak ditemukan atau dihapus",
      });
      throw new AppError(401, "Email atau password salah");
    }

    if (!user.isActive) {
      await this.logLoginAttempt({
        userId: user.id,
        email: input.email,
        meta,
        success: false,
        reason: "Akun dinonaktifkan",
      });
      throw new AppError(403, "Akun Anda sedang dinonaktifkan oleh administrator");
    }

    const now = new Date();
    if (user.lockedUntil && user.lockedUntil.getTime() > now.getTime()) {
      await this.logLoginAttempt({
        userId: user.id,
        email: input.email,
        meta,
        success: false,
        reason: "Akun terkunci sementara",
      });
      throw new AppError(
        423,
        "Terlalu banyak percobaan gagal. Akun dikunci sementara selama 15 menit"
      );
    }

    const isValid = await bcrypt.compare(input.password, user.passwordHash);
    if (!isValid) {
      const nextAttempts =
        (user.lockedUntil && user.lockedUntil.getTime() <= now.getTime()
          ? 0
          : user.failedLoginAttempts) + 1;
      const shouldLock = nextAttempts >= MAX_FAILED_LOGIN_ATTEMPTS;
      const lockedUntil = shouldLock
        ? new Date(now.getTime() + LOCKOUT_MINUTES * 60 * 1000)
        : null;

      await this.prisma.user.update({
        where: { id: user.id },
        data: {
          failedLoginAttempts: nextAttempts,
          ...(lockedUntil ? { lockedUntil } : {}),
        },
      });

      await this.logLoginAttempt({
        userId: user.id,
        email: input.email,
        meta,
        success: false,
        reason: shouldLock ? "Dikunci 5x gagal login" : "Password salah",
      });

      if (shouldLock) {
        await sendUserNotification(this.prisma, {
          userId: user.id,
          category: "security",
          title: "Akun Terkunci Sementara",
          message:
            "Terdeteksi 5 kali percobaan masuk gagal. Akun dikunci selama 15 menit demi keamanan.",
        });
        throw new AppError(
          423,
          "Terlalu banyak percobaan gagal. Akun dikunci sementara selama 15 menit"
        );
      }

      throw new AppError(401, "Email atau password salah");
    }

    if (!user.emailVerified) {
      await this.logLoginAttempt({
        userId: user.id,
        email: input.email,
        meta,
        success: false,
        reason: "Email belum diverifikasi",
      });
      throw new AppError(403, "Email belum diverifikasi. Silakan cek kotak masuk Anda");
    }

    if (user.failedLoginAttempts > 0 || user.lockedUntil) {
      await this.prisma.user.update({
        where: { id: user.id },
        data: { failedLoginAttempts: 0, lockedUntil: null },
      });
    }

    if (user.twoFactorEnabled) {
      const otpCode = String(crypto.randomInt(100000, 999999));
      await this.prisma.verificationToken.updateMany({
        where: { userId: user.id, type: "otp_2fa", usedAt: null },
        data: { usedAt: now },
      });
      await this.prisma.verificationToken.create({
        data: {
          userId: user.id,
          type: "otp_2fa",
          tokenHash: sha256Hex(otpCode),
          expiresAt: new Date(now.getTime() + 10 * 60 * 1000),
        },
      });

      await this.emailGateway
        .sendEmail({
          to: user.email,
          subject: "[HOSTELIA] Kode Verifikasi Dua Langkah (OTP)",
          html: `<p>Halo <strong>${escapeHtml(user.name)}</strong>, kode OTP masuk Anda adalah: <strong style="font-size:20px">${otpCode}</strong> (berlaku 10 menit).</p>`,
          text: `Kode OTP HOSTELIA Anda: ${otpCode} (berlaku 10 menit).`,
        })
        .catch(() => {});

      const challengeToken = jwt.sign(
        { sub: user.id, purpose: "2fa" },
        env.JWT_SECRET,
        { algorithm: "HS256", expiresIn: "10m" }
      );

      return {
        requiresTwoFactor: true,
        challengeToken,
        ...(env.NODE_ENV !== "production" ? { devOtpCode: otpCode } : {}),
      };
    }

    const publicUser: PublicUserDto = {
      id: user.id,
      name: user.name,
      email: user.email,
      phone: user.phone,
      role: user.role,
    };

    await this.logLoginAttempt({
      userId: user.id,
      email: input.email,
      meta,
      success: true,
      reason: "Password valid",
    });

    return this.issueSessionAndToken(publicUser, {
      ...meta,
      deviceName: input.deviceName,
    });
  }

  async verifyTwoFactorLogin(
    input: TwoFactorVerifyInput,
    meta?: RequestClientMeta
  ): Promise<AuthResponseDto> {
    let userId: number;
    try {
      const payload = jwt.verify(input.challengeToken, env.JWT_SECRET, {
        algorithms: ["HS256"],
      }) as jwt.JwtPayload & { purpose?: string };
      if (payload.purpose !== "2fa") throw new Error("Invalid purpose");
      userId = Number(payload.sub);
    } catch {
      throw new AppError(401, "Tantangan verifikasi dua langkah tidak valid");
    }

    const tokenRow = await this.prisma.verificationToken.findUnique({
      where: { tokenHash: sha256Hex(input.code) },
    });
    const now = new Date();
    if (
      !tokenRow ||
      tokenRow.userId !== userId ||
      tokenRow.type !== "otp_2fa" ||
      tokenRow.usedAt !== null ||
      tokenRow.expiresAt.getTime() <= now.getTime()
    ) {
      throw new AppError(400, "Kode OTP salah atau sudah kedaluwarsa");
    }

    await this.prisma.verificationToken.update({
      where: { id: tokenRow.id },
      data: { usedAt: now },
    });

    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, name: true, email: true, phone: true, role: true },
    });
    if (!user) throw new AppError(404, "Pengguna tidak ditemukan");

    await this.logLoginAttempt({
      userId: user.id,
      email: user.email,
      meta,
      success: true,
      reason: "2FA OTP valid",
    });

    return this.issueSessionAndToken(user, { ...meta, deviceName: input.deviceName });
  }

  async setTwoFactor(userId: number, enabled: boolean) {
    await this.prisma.user.update({
      where: { id: userId },
      data: { twoFactorEnabled: enabled },
    });
    await recordAuditLog(this.prisma, {
      actorId: userId,
      tableName: "users",
      recordId: userId,
      action: "UPDATE",
      newData: { twoFactorEnabled: enabled },
    });
    return { twoFactorEnabled: enabled };
  }

  async getMe(userId: number): Promise<UserProfileDto> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        name: true,
        email: true,
        phone: true,
        role: true,
        twoFactorEnabled: true,
        emailVerified: true,
        deletedAt: true,
        anonymizedAt: true,
        createdAt: true,
      },
    });

    if (!user || user.deletedAt || user.anonymizedAt) {
      throw new AppError(401, "User tidak ditemukan");
    }

    return {
      id: user.id,
      name: user.name,
      email: user.email,
      phone: user.phone,
      role: user.role,
      twoFactorEnabled: user.twoFactorEnabled,
      emailVerified: user.emailVerified,
      createdAt: user.createdAt,
    };
  }

  async updateMe(userId: number, input: UpdateMeInput): Promise<PublicUserDto> {
    const existing = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { id: true },
    });
    if (!existing) throw new AppError(401, "User tidak ditemukan");

    const updated = await this.prisma.user.update({
      where: { id: userId },
      data: {
        ...(input.name !== undefined ? { name: input.name } : {}),
        ...(input.phone !== undefined ? { phone: input.phone } : {}),
      },
      select: { id: true, name: true, email: true, phone: true, role: true },
    });
    return updated;
  }

  async changePassword(userId: number, input: ChangePasswordInput, currentJti?: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, name: true, email: true, passwordHash: true },
    });
    if (!user) throw new AppError(404, "Pengguna tidak ditemukan");

    const valid = await bcrypt.compare(input.oldPassword, user.passwordHash);
    if (!valid) {
      throw new AppError(400, "Password lama tidak sesuai");
    }

    const passwordHash = await bcrypt.hash(input.newPassword, BCRYPT_ROUNDS);
    await this.prisma.user.update({
      where: { id: userId },
      data: { passwordHash },
    });

    // Revoke other active sessions upon password change
    await this.prisma.userSession.updateMany({
      where: {
        userId,
        revokedAt: null,
        ...(currentJti ? { NOT: { jti: currentJti } } : {}),
      },
      data: { revokedAt: new Date() },
    });

    await sendUserNotification(this.prisma, {
      userId,
      category: "security",
      title: "Password Berhasil Diubah",
      message: "Password akun HOSTELIA Anda baru saja diperbarui.",
    });

    return { changed: true };
  }

  async listSessions(userId: number, currentJti?: string) {
    const rows = await this.prisma.userSession.findMany({
      where: { userId, revokedAt: null },
      orderBy: [{ createdAt: "desc" }],
    });
    const now = Date.now();
    return rows
      .filter((s) => s.expiresAt.getTime() > now)
      .map((s) => ({
        id: s.id,
        deviceName: s.deviceName,
        ipAddress: s.ipAddress,
        isTrusted: s.isTrusted,
        isCurrent: Boolean(currentJti && s.jti === currentJti),
        lastActiveAt: s.lastActiveAt.toISOString(),
        expiresAt: s.expiresAt.toISOString(),
        createdAt: s.createdAt.toISOString(),
      }));
  }

  async revokeSession(userId: number, sessionId: number) {
    const sess = await this.prisma.userSession.findUnique({
      where: { id: sessionId },
    });
    if (!sess || sess.userId !== userId) {
      throw new AppError(404, "Sesi perangkat tidak ditemukan");
    }
    await this.prisma.userSession.update({
      where: { id: sessionId },
      data: { revokedAt: new Date() },
    });
    return { revokedId: sessionId };
  }

  async logoutAllDevices(userId: number) {
    const result = await this.prisma.userSession.updateMany({
      where: { userId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    return { revokedCount: result.count };
  }

  async listMyLoginHistory(userId: number) {
    const rows = await this.prisma.loginHistory.findMany({
      where: { userId },
      orderBy: [{ createdAt: "desc" }],
      take: 30,
    });
    return rows.map((h) => ({
      id: h.id,
      email: h.email,
      ipAddress: h.ipAddress,
      userAgent: h.userAgent,
      success: h.success,
      reason: h.reason,
      createdAt: h.createdAt.toISOString(),
    }));
  }

  async requestMagicLink(email: string) {
    const user = await this.prisma.user.findUnique({
      where: { email },
      select: { id: true, name: true, email: true, isActive: true },
    });
    if (!user || !user.isActive) {
      return { message: "Jika email terdaftar, tautan masuk sekali pakai telah dikirim." };
    }
    const raw = crypto.randomBytes(24).toString("hex");
    await this.prisma.verificationToken.create({
      data: {
        userId: user.id,
        type: "magic_link",
        tokenHash: sha256Hex(raw),
        expiresAt: new Date(Date.now() + 15 * 60 * 1000),
      },
    });
    const origin = getClientOrigins()[0]?.replace(/\/$/, "") ?? "http://localhost:5180";
    const magicUrl = `${origin}/login?magicToken=${raw}`;
    await this.emailGateway
      .sendEmail({
        to: user.email,
        subject: "[HOSTELIA] Tautan Masuk Sekali Pakai",
        html: `<p>Halo ${escapeHtml(user.name)}, klik <a href="${magicUrl}">tautan masuk ini</a> untuk masuk tanpa kata sandi (berlaku 15 menit).</p>`,
        text: `Masuk HOSTELIA: ${magicUrl}`,
      })
      .catch(() => {});

    return {
      message: "Jika email terdaftar, tautan masuk sekali pakai telah dikirim.",
      ...(env.NODE_ENV !== "production" ? { devMagicToken: raw } : {}),
    };
  }

  async verifyMagicLink(input: MagicLinkVerifyInput, meta?: RequestClientMeta) {
    const row = await this.prisma.verificationToken.findUnique({
      where: { tokenHash: sha256Hex(input.token) },
    });
    const now = new Date();
    if (
      !row ||
      row.type !== "magic_link" ||
      row.usedAt !== null ||
      row.expiresAt.getTime() <= now.getTime()
    ) {
      throw new AppError(400, "Tautan masuk tidak valid atau sudah kedaluwarsa");
    }

    await this.prisma.verificationToken.update({
      where: { id: row.id },
      data: { usedAt: now },
    });

    const user = await this.prisma.user.findUnique({
      where: { id: row.userId },
      select: { id: true, name: true, email: true, phone: true, role: true, isActive: true },
    });
    if (!user || !user.isActive) {
      throw new AppError(403, "Akun tidak aktif");
    }

    await this.logLoginAttempt({
      userId: user.id,
      email: user.email,
      meta,
      success: true,
      reason: "Magic link valid",
    });

    return this.issueSessionAndToken(
      { id: user.id, name: user.name, email: user.email, phone: user.phone, role: user.role },
      { ...meta, deviceName: input.deviceName }
    );
  }

  private async sendVerificationEmail(email: string, name: string, rawToken: string) {
    const origin = getClientOrigins()[0]?.replace(/\/$/, "") ?? "http://localhost:5180";
    const verifyUrl = `${origin}/login?verifyToken=${rawToken}`;
    await this.emailGateway
      .sendEmail({
        to: email,
        subject: "[HOSTELIA] Verifikasi Email Pendaftaran",
        html: `<p>Halo ${escapeHtml(name)}, klik <a href="${verifyUrl}">Verifikasi Email</a> (berlaku 24 jam).</p>`,
        text: `Verifikasi email HOSTELIA: ${verifyUrl}`,
      })
      .catch(() => {});
  }

  async resendVerificationEmail(email: string) {
    const user = await this.prisma.user.findUnique({
      where: { email },
      select: { id: true, name: true, email: true, emailVerified: true },
    });
    if (!user || user.emailVerified) {
      return { sent: true };
    }
    const raw = crypto.randomBytes(24).toString("hex");
    await this.prisma.verificationToken.create({
      data: {
        userId: user.id,
        type: "email_verify",
        tokenHash: sha256Hex(raw),
        expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
      },
    });
    await this.sendVerificationEmail(user.email, user.name, raw);
    return {
      sent: true,
      ...(env.NODE_ENV !== "production" ? { devVerifyToken: raw } : {}),
    };
  }

  async confirmEmailVerification(rawToken: string) {
    const row = await this.prisma.verificationToken.findUnique({
      where: { tokenHash: sha256Hex(rawToken) },
    });
    const now = new Date();
    if (
      !row ||
      row.type !== "email_verify" ||
      row.usedAt !== null ||
      row.expiresAt.getTime() <= now.getTime()
    ) {
      throw new AppError(400, "Token verifikasi email tidak valid atau kedaluwarsa");
    }
    await this.prisma.$transaction(async (tx) => {
      await tx.verificationToken.update({
        where: { id: row.id },
        data: { usedAt: now },
      });
      await tx.user.update({
        where: { id: row.userId },
        data: { emailVerified: true },
      });
    });
    return { verified: true };
  }

  async loginWithGoogle(input: GoogleLoginInput, meta?: RequestClientMeta) {
    let gPayload: GoogleTokenPayload;
    try {
      gPayload = await this.googleGateway.verifyIdToken(input.idToken);
    } catch (err) {
      if (err instanceof AppError) throw err;
      throw new AppError(401, "Token Google tidak valid atau kedaluwarsa");
    }
    const provider = "google";

    const existingIdentity = await this.prisma.externalIdentity.findUnique({
      where: {
        provider_providerUserId: {
          provider,
          providerUserId: gPayload.sub,
        },
      },
    });

    let user: PublicUserDto | null = null;

    if (existingIdentity) {
      const found = await this.prisma.user.findUnique({
        where: { id: existingIdentity.userId },
        select: { id: true, name: true, email: true, phone: true, role: true, isActive: true },
      });
      if (!found || !found.isActive) {
        throw new AppError(403, "Akun tertaut sedang dinonaktifkan");
      }
      user = found;
    } else {
      // Atomic create or link inside transaction so no half-created user remains if identity fails
      user = await this.prisma.$transaction(async (tx) => {
        let local = await tx.user.findUnique({
          where: { email: gPayload.email },
          select: { id: true, name: true, email: true, phone: true, role: true, isActive: true },
        });
        if (!local) {
          const placeholderHash = await bcrypt.hash(crypto.randomBytes(16).toString("hex"), 6);
          local = await tx.user.create({
            data: {
              name: gPayload.name,
              email: gPayload.email,
              phone: null,
              passwordHash: placeholderHash,
              role: "guest",
              emailVerified: true,
            },
            select: { id: true, name: true, email: true, phone: true, role: true, isActive: true },
          });
        }
        await tx.externalIdentity.create({
          data: {
            userId: local.id,
            provider,
            providerUserId: gPayload.sub,
            email: gPayload.email,
          },
        });
        return {
          id: local.id,
          name: local.name,
          email: local.email,
          phone: local.phone,
          role: local.role,
        };
      });
    }

    await this.logLoginAttempt({
      userId: user.id,
      email: user.email,
      meta,
      success: true,
      reason: "Google OAuth valid",
    });

    return this.issueSessionAndToken(user, { ...meta, deviceName: input.deviceName });
  }

  async recordPrivacyConsent(userId: number, policyVersion: string) {
    const now = new Date();
    await this.prisma.user.update({
      where: { id: userId },
      data: { consentVersion: policyVersion, consentAcceptedAt: now },
    });
    const created = await this.prisma.privacyConsent.create({
      data: { userId, policyVersion },
    });
    return { id: created.id, policyVersion, acceptedAt: now.toISOString() };
  }

  async exportMyPersonalData(userId: number) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        name: true,
        email: true,
        phone: true,
        role: true,
        consentVersion: true,
        consentAcceptedAt: true,
        createdAt: true,
      },
    });
    if (!user) throw new AppError(404, "Pengguna tidak ditemukan");

    const [reservations, reviews, loginHistories, consents] = await Promise.all([
      this.prisma.reservation.findMany({ where: { userId } }),
      this.prisma.review.findMany({ where: { userId } }),
      this.prisma.loginHistory.findMany({ where: { userId }, take: 50 }),
      this.prisma.privacyConsent.findMany({ where: { userId } }),
    ]);

    await recordAuditLog(this.prisma, {
      actorId: userId,
      tableName: "users",
      recordId: userId,
      action: "ACTION",
      newData: { action: "PERSONAL_DATA_EXPORT" },
    });

    return {
      exportedAt: new Date().toISOString(),
      user,
      reservationsCount: reservations.length,
      reservations: reservations.map((r) => ({
        bookingCode: r.bookingCode,
        checkIn: r.checkIn,
        checkOut: r.checkOut,
        totalPrice: Number(r.totalPrice),
        status: r.status,
      })),
      reviews,
      loginHistoriesCount: loginHistories.length,
      consents,
    };
  }

  async requestDataDeletion(userId: number, reason?: string) {
    const scheduledFor = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
    const created = await this.prisma.dataDeletionRequest.create({
      data: {
        userId,
        reason: reason ?? "Permintaan penghapusan data pribadi oleh pengguna",
        status: "pending",
        scheduledFor,
      },
    });
    return {
      id: created.id,
      status: created.status,
      scheduledFor: created.scheduledFor.toISOString(),
    };
  }

  async forgotPassword(
    input: ForgotPasswordInput
  ): Promise<{ message: string; devResetUrl?: string }> {
    const user = await this.prisma.user.findUnique({
      where: { email: input.email },
      select: { id: true, name: true, email: true },
    });

    if (!user) return { message: FORGOT_PASSWORD_GENERIC_MESSAGE };

    const rawToken = crypto.randomBytes(32).toString("hex");
    const tokenHash = sha256Hex(rawToken);
    const now = new Date();
    const expiresAt = new Date(now.getTime() + RESET_TOKEN_TTL_MINUTES * 60 * 1000);

    await this.prisma.$transaction(
      async (tx) => {
        await tx.passwordResetToken.updateMany({
          where: { userId: user.id, usedAt: null },
          data: { usedAt: now },
        });
        await tx.passwordResetToken.create({
          data: { userId: user.id, tokenHash, expiresAt },
        });
      },
      { maxWait: 10_000, timeout: 20_000 }
    );

    const primaryOrigin = getClientOrigins()[0]?.replace(/\/$/, "") ?? "http://localhost:5180";
    const resetUrl = `${primaryOrigin}/reset-password?token=${rawToken}`;

    try {
      const template = buildPasswordResetEmail({
        name: user.name,
        resetUrl,
        expiresMinutes: RESET_TOKEN_TTL_MINUTES,
      });
      await this.emailGateway.sendEmail({ to: user.email, ...template });
    } catch (err) {
      console.error("[AuthService] Gagal mengirim email reset password:", err);
    }

    if (env.NODE_ENV === "development" && !this.emailGateway.isConfigured()) {
      return { message: FORGOT_PASSWORD_GENERIC_MESSAGE, devResetUrl: resetUrl };
    }
    return { message: FORGOT_PASSWORD_GENERIC_MESSAGE };
  }

  async verifyResetToken(rawToken: string): Promise<{ valid: boolean }> {
    const record = await this.prisma.passwordResetToken.findUnique({
      where: { tokenHash: sha256Hex(rawToken) },
      select: { id: true, usedAt: true, expiresAt: true },
    });
    const valid = Boolean(
      record && record.usedAt === null && record.expiresAt.getTime() > Date.now()
    );
    return { valid };
  }

  async resetPassword(input: ResetPasswordInput): Promise<{ reset: boolean }> {
    const record = await this.prisma.passwordResetToken.findUnique({
      where: { tokenHash: sha256Hex(input.token) },
      select: { id: true, userId: true, usedAt: true, expiresAt: true },
    });

    const now = new Date();
    if (!record || record.usedAt !== null || record.expiresAt.getTime() <= now.getTime()) {
      throw new AppError(400, "Tautan reset password tidak valid atau sudah kedaluwarsa");
    }

    const passwordHash = await bcrypt.hash(input.newPassword, BCRYPT_ROUNDS);
    await this.prisma.$transaction(
      async (tx) => {
        await tx.user.update({ where: { id: record.userId }, data: { passwordHash } });
        await tx.passwordResetToken.update({ where: { id: record.id }, data: { usedAt: now } });
        await tx.passwordResetToken.updateMany({
          where: { userId: record.userId, usedAt: null },
          data: { usedAt: now },
        });
        await tx.userSession.updateMany({
          where: { userId: record.userId, revokedAt: null },
          data: { revokedAt: now },
        });
      },
      { maxWait: 10_000, timeout: 20_000 }
    );

    try {
      const user = await this.prisma.user.findUnique({
        where: { id: record.userId },
        select: { name: true, email: true },
      });
      if (user) {
        const primaryOrigin = getClientOrigins()[0]?.replace(/\/$/, "") ?? "http://localhost:5180";
        const template = buildPasswordChangedEmail({
          name: user.name,
          loginUrl: `${primaryOrigin}/login`,
        });
        await this.emailGateway.sendEmail({ to: user.email, ...template });
      }
    } catch (err) {
      console.error("[AuthService] Gagal mengirim email konfirmasi password:", err);
    }

    return { reset: true };
  }
}
