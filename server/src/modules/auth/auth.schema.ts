import { z } from "zod";
import { validatePasswordPolicy } from "../../utils/security";

const preprocessOptionalPhone = (val: unknown): unknown => {
  if (val === undefined) return undefined;
  if (val === null) return null;
  if (typeof val === "string") {
    const trimmed = val.trim();
    return trimmed === "" ? null : trimmed;
  }
  return val;
};

const optionalPhoneSchema = z.preprocess(
  preprocessOptionalPhone,
  z
    .string({ invalid_type_error: "Nomor telepon harus berupa teks" })
    .max(25, "Nomor telepon maksimal 25 karakter")
    .nullable()
    .optional()
);

const strongPasswordSchema = z
  .string({ required_error: "Password wajib diisi" })
  .min(8, "Password minimal 8 karakter")
  .max(100, "Password maksimal 100 karakter")
  .superRefine((pw, ctx) => {
    const err = validatePasswordPolicy(pw);
    if (err) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: err });
    }
  });

export const registerSchema = z.object({
  name: z
    .string({ required_error: "Nama wajib diisi" })
    .trim()
    .min(2, "Nama minimal 2 karakter")
    .max(100, "Nama maksimal 100 karakter"),
  email: z
    .string({ required_error: "Email wajib diisi" })
    .trim()
    .toLowerCase()
    .email("Format email tidak valid")
    .max(120, "Email maksimal 120 karakter"),
  phone: optionalPhoneSchema,
  password: strongPasswordSchema,
  consentVersion: z.string().trim().max(30).optional(),
  requireEmailVerification: z.boolean().optional(),
});

export const loginSchema = z.object({
  email: z
    .string({ required_error: "Email wajib diisi" })
    .trim()
    .toLowerCase()
    .email("Format email tidak valid")
    .max(120, "Email maksimal 120 karakter"),
  password: z
    .string({ required_error: "Password wajib diisi" })
    .min(1, "Password wajib diisi"),
  deviceName: z.string().trim().max(120).optional(),
});

export const updateMeSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(2, "Nama minimal 2 karakter")
      .max(100, "Nama maksimal 100 karakter")
      .optional(),
    phone: optionalPhoneSchema,
  })
  .refine((data) => data.name !== undefined || data.phone !== undefined, {
    message: "Minimal satu field (name atau phone) harus diisi",
  });

export const forgotPasswordSchema = z.object({
  email: z
    .string({ required_error: "Email wajib diisi" })
    .trim()
    .toLowerCase()
    .email("Format email tidak valid")
    .max(120, "Email maksimal 120 karakter"),
});

export const verifyResetTokenQuerySchema = z.object({
  token: z
    .string({ required_error: "Token wajib diisi" })
    .trim()
    .min(16, "Token tidak valid")
    .max(128, "Token tidak valid"),
});

export const resetPasswordSchema = z.object({
  token: z
    .string({ required_error: "Token wajib diisi" })
    .trim()
    .min(16, "Token tidak valid")
    .max(128, "Token tidak valid"),
  newPassword: strongPasswordSchema,
});

export const changePasswordSchema = z.object({
  oldPassword: z
    .string({ required_error: "Password lama wajib diisi" })
    .min(1, "Password lama wajib diisi"),
  newPassword: strongPasswordSchema,
});

export const twoFactorVerifySchema = z.object({
  challengeToken: z.string().min(16, "Token tantangan tidak valid"),
  code: z.string().trim().regex(/^\d{6}$/, "Kode OTP harus 6 digit angka"),
  deviceName: z.string().trim().max(120).optional(),
});

export const magicLinkVerifySchema = z.object({
  token: z.string().trim().min(16, "Token tidak valid").max(128),
  deviceName: z.string().trim().max(120).optional(),
});

export const googleLoginSchema = z.object({
  idToken: z.string().trim().min(10, "Token Google tidak valid"),
  deviceName: z.string().trim().max(120).optional(),
});

export const sessionIdParamSchema = z.object({
  id: z.coerce.number().int().positive("ID sesi tidak valid"),
});

export const consentSchema = z.object({
  policyVersion: z.string().trim().min(1).max(30).default("v1.0-2026"),
});

export const deletionRequestSchema = z.object({
  reason: z.string().trim().max(500).optional(),
});

export type RegisterInput = z.infer<typeof registerSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
export type UpdateMeInput = z.infer<typeof updateMeSchema>;
export type ForgotPasswordInput = z.infer<typeof forgotPasswordSchema>;
export type VerifyResetTokenQuery = z.infer<typeof verifyResetTokenQuerySchema>;
export type ResetPasswordInput = z.infer<typeof resetPasswordSchema>;
export type ChangePasswordInput = z.infer<typeof changePasswordSchema>;
export type TwoFactorVerifyInput = z.infer<typeof twoFactorVerifySchema>;
export type MagicLinkVerifyInput = z.infer<typeof magicLinkVerifySchema>;
export type GoogleLoginInput = z.infer<typeof googleLoginSchema>;
