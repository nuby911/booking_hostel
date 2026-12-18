import { z } from "zod";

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
  password: z
    .string({ required_error: "Password wajib diisi" })
    .min(6, "Password minimal 6 karakter")
    .max(100, "Password maksimal 100 karakter"),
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
  newPassword: z
    .string({ required_error: "Password baru wajib diisi" })
    .min(6, "Password minimal 6 karakter")
    .max(100, "Password maksimal 100 karakter"),
});

export type RegisterInput = z.infer<typeof registerSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
export type UpdateMeInput = z.infer<typeof updateMeSchema>;
export type ForgotPasswordInput = z.infer<typeof forgotPasswordSchema>;
export type VerifyResetTokenQuery = z.infer<typeof verifyResetTokenQuerySchema>;
export type ResetPasswordInput = z.infer<typeof resetPasswordSchema>;
