import crypto from "node:crypto";
import type { PrismaClient, UserRole } from "@prisma/client";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import {
  buildPasswordChangedEmail,
  buildPasswordResetEmail,
  createEmailGateway,
  type EmailGateway,
} from "../../config/email";
import { env, getClientOrigins } from "../../config/env";
import { AppError } from "../../middlewares/error.middleware";
import type {
  ForgotPasswordInput,
  LoginInput,
  RegisterInput,
  ResetPasswordInput,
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
  createdAt: Date;
}

export interface AuthResponseDto {
  token: string;
  user: PublicUserDto;
}

const BCRYPT_ROUNDS = 10;
const RESET_TOKEN_TTL_MINUTES = 30;
const FORGOT_PASSWORD_GENERIC_MESSAGE =
  "Jika email terdaftar, tautan reset password telah dikirim.";

function hashResetToken(rawToken: string): string {
  return crypto.createHash("sha256").update(rawToken).digest("hex");
}

function signAuthToken(user: {
  id: number;
  email: string;
  role: UserRole;
}): string {
  return jwt.sign(
    {
      sub: user.id,
      email: user.email,
      role: user.role,
    },
    env.JWT_SECRET,
    {
      algorithm: "HS256",
      expiresIn: env.JWT_EXPIRES_IN as jwt.SignOptions["expiresIn"],
    }
  );
}

export class AuthService {
  constructor(
    private readonly prisma: PrismaClient,
    private readonly emailGateway: EmailGateway = createEmailGateway()
  ) {}

  async register(input: RegisterInput): Promise<AuthResponseDto> {
    const existing = await this.prisma.user.findUnique({
      where: { email: input.email },
      select: { id: true },
    });

    if (existing) {
      throw new AppError(409, "Email sudah terdaftar");
    }

    const passwordHash = await bcrypt.hash(input.password, BCRYPT_ROUNDS);

    const user = await this.prisma.user.create({
      data: {
        name: input.name,
        email: input.email,
        phone: input.phone ?? null,
        passwordHash,
        role: "guest",
      },
      select: {
        id: true,
        name: true,
        email: true,
        phone: true,
        role: true,
      },
    });

    const token = signAuthToken(user);

    return { token, user };
  }

  async login(input: LoginInput): Promise<AuthResponseDto> {
    const user = await this.prisma.user.findUnique({
      where: { email: input.email },
      select: {
        id: true,
        name: true,
        email: true,
        phone: true,
        role: true,
        passwordHash: true,
      },
    });

    if (!user) {
      throw new AppError(401, "Email atau password salah");
    }

    const isValid = await bcrypt.compare(input.password, user.passwordHash);
    if (!isValid) {
      throw new AppError(401, "Email atau password salah");
    }

    const publicUser: PublicUserDto = {
      id: user.id,
      name: user.name,
      email: user.email,
      phone: user.phone,
      role: user.role,
    };

    const token = signAuthToken(publicUser);

    return { token, user: publicUser };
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
        createdAt: true,
      },
    });

    if (!user) {
      throw new AppError(401, "User tidak ditemukan");
    }

    return user;
  }

  async updateMe(
    userId: number,
    input: UpdateMeInput
  ): Promise<PublicUserDto> {
    const existing = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { id: true },
    });

    if (!existing) {
      throw new AppError(401, "User tidak ditemukan");
    }

    const data: { name?: string; phone?: string | null } = {};
    if (input.name !== undefined) {
      data.name = input.name;
    }
    if (input.phone !== undefined) {
      data.phone = input.phone;
    }

    const updated = await this.prisma.user.update({
      where: { id: userId },
      data,
      select: {
        id: true,
        name: true,
        email: true,
        phone: true,
        role: true,
      },
    });

    return updated;
  }

  async forgotPassword(
    input: ForgotPasswordInput
  ): Promise<{ message: string; devResetUrl?: string }> {
    const user = await this.prisma.user.findUnique({
      where: { email: input.email },
      select: {
        id: true,
        name: true,
        email: true,
      },
    });

    if (!user) {
      return { message: FORGOT_PASSWORD_GENERIC_MESSAGE };
    }

    const rawToken = crypto.randomBytes(32).toString("hex");
    const tokenHash = hashResetToken(rawToken);
    const now = new Date();
    const expiresAt = new Date(
      now.getTime() + RESET_TOKEN_TTL_MINUTES * 60 * 1000
    );

    await this.prisma.$transaction(
      async (tx) => {
        await tx.passwordResetToken.updateMany({
          where: { userId: user.id, usedAt: null },
          data: { usedAt: now },
        });

        await tx.passwordResetToken.create({
          data: {
            userId: user.id,
            tokenHash,
            expiresAt,
          },
        });
      },
      { maxWait: 10_000, timeout: 20_000 }
    );

    const primaryOrigin =
      getClientOrigins()[0]?.replace(/\/$/, "") ?? "http://localhost:5180";
    const resetUrl = `${primaryOrigin}/reset-password?token=${rawToken}`;

    try {
      const template = buildPasswordResetEmail({
        name: user.name,
        resetUrl,
        expiresMinutes: RESET_TOKEN_TTL_MINUTES,
      });
      await this.emailGateway.sendEmail({
        to: user.email,
        ...template,
      });
    } catch (err) {
      console.error("[AuthService] Gagal mengirim email reset password:", err);
    }

    if (env.NODE_ENV === "development" && !this.emailGateway.isConfigured()) {
      return {
        message: FORGOT_PASSWORD_GENERIC_MESSAGE,
        devResetUrl: resetUrl,
      };
    }

    return { message: FORGOT_PASSWORD_GENERIC_MESSAGE };
  }

  async verifyResetToken(rawToken: string): Promise<{ valid: boolean }> {
    const tokenHash = hashResetToken(rawToken);
    const record = await this.prisma.passwordResetToken.findUnique({
      where: { tokenHash },
      select: {
        id: true,
        usedAt: true,
        expiresAt: true,
      },
    });

    const valid = Boolean(
      record &&
        record.usedAt === null &&
        record.expiresAt.getTime() > Date.now()
    );

    return { valid };
  }

  async resetPassword(input: ResetPasswordInput): Promise<{ reset: boolean }> {
    const tokenHash = hashResetToken(input.token);
    const record = await this.prisma.passwordResetToken.findUnique({
      where: { tokenHash },
      select: {
        id: true,
        userId: true,
        usedAt: true,
        expiresAt: true,
      },
    });

    const now = new Date();
    if (!record || record.usedAt !== null || record.expiresAt.getTime() <= now.getTime()) {
      throw new AppError(
        400,
        "Tautan reset password tidak valid atau sudah kedaluwarsa"
      );
    }

    const passwordHash = await bcrypt.hash(input.newPassword, BCRYPT_ROUNDS);

    await this.prisma.$transaction(
      async (tx) => {
        await tx.user.update({
          where: { id: record.userId },
          data: { passwordHash },
        });

        await tx.passwordResetToken.update({
          where: { id: record.id },
          data: { usedAt: now },
        });

        await tx.passwordResetToken.updateMany({
          where: { userId: record.userId, usedAt: null },
          data: { usedAt: now },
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
        const primaryOrigin =
          getClientOrigins()[0]?.replace(/\/$/, "") ?? "http://localhost:5180";
        const template = buildPasswordChangedEmail({
          name: user.name,
          loginUrl: `${primaryOrigin}/login`,
        });
        await this.emailGateway.sendEmail({
          to: user.email,
          ...template,
        });
      }
    } catch (err) {
      console.error("[AuthService] Gagal mengirim email konfirmasi password:", err);
    }

    return { reset: true };
  }
}
