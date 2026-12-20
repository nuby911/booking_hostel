import { z } from "zod";
import { tryParseUtcDate } from "../../utils/date";

const emptyToUndefined = (val: unknown) =>
  typeof val === "string" && val.trim() === "" ? undefined : val;

export const idParamSchema = z.object({
  id: z.coerce.number().int("ID tidak valid").positive("ID tidak valid"),
});

export const roomImageParamSchema = z.object({
  id: z.coerce.number().int("ID kamar tidak valid").positive("ID kamar tidak valid"),
  imageId: z.coerce
    .number()
    .int("ID foto tidak valid")
    .positive("ID foto tidak valid"),
});

export const createRoomSchema = z.object({
  roomNumber: z
    .string({ required_error: "Nomor kamar wajib diisi" })
    .trim()
    .min(1, "Nomor kamar wajib diisi")
    .max(20, "Nomor kamar maksimal 20 karakter"),
  name: z
    .string({ required_error: "Nama kamar wajib diisi" })
    .trim()
    .min(2, "Nama kamar minimal 2 karakter")
    .max(120, "Nama kamar maksimal 120 karakter"),
  description: z
    .string()
    .trim()
    .max(2000, "Deskripsi maksimal 2000 karakter")
    .optional()
    .nullable()
    .transform((v) => (v === "" ? null : v ?? null)),
  capacity: z.coerce
    .number({ required_error: "Kapasitas wajib diisi" })
    .int("Kapasitas harus bilangan bulat")
    .min(1, "Kapasitas minimal 1")
    .max(20, "Kapasitas maksimal 20"),
  pricePerNight: z.coerce
    .number({ required_error: "Harga wajib diisi" })
    .positive("Harga harus lebih dari 0")
    .max(100_000_000, "Harga terlalu besar"),
  status: z.enum(["active", "maintenance"]).default("active"),
  facilityIds: z
    .array(z.coerce.number().int().positive())
    .optional()
    .default([]),
});

export const updateRoomSchema = z
  .object({
    roomNumber: z.string().trim().min(1).max(20).optional(),
    name: z.string().trim().min(2).max(120).optional(),
    description: z
      .string()
      .trim()
      .max(2000)
      .nullable()
      .optional()
      .transform((v) => (v === "" ? null : v)),
    capacity: z.coerce.number().int().min(1).max(20).optional(),
    pricePerNight: z.coerce.number().positive().max(100_000_000).optional(),
    status: z.enum(["active", "maintenance"]).optional(),
    facilityIds: z.array(z.coerce.number().int().positive()).optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: "Minimal satu field harus diubah",
  });

export const createFacilitySchema = z.object({
  name: z
    .string({ required_error: "Nama fasilitas wajib diisi" })
    .trim()
    .min(2, "Nama fasilitas minimal 2 karakter")
    .max(80, "Nama fasilitas maksimal 80 karakter"),
  icon: z
    .string()
    .trim()
    .min(1)
    .max(50)
    .default("check"),
  parentId: z.coerce.number().int().positive().nullable().optional(),
});

export const updateFacilitySchema = z
  .object({
    name: z.string().trim().min(2).max(80).optional(),
    icon: z.string().trim().min(1).max(50).optional(),
    parentId: z.coerce.number().int().positive().nullable().optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: "Minimal satu field harus diubah",
  });

export const adminReservationsQuerySchema = z.object({
  status: z.preprocess(
    emptyToUndefined,
    z
      .enum([
        "pending_payment",
        "confirmed",
        "checked_in",
        "completed",
        "cancelled",
        "expired",
      ])
      .optional()
  ),
  search: z.preprocess(emptyToUndefined, z.string().trim().max(100).optional()),
  from: z.preprocess(
    emptyToUndefined,
    z
      .string()
      .trim()
      .refine((v) => tryParseUtcDate(v) !== null, {
        message: "Format tanggal 'from' harus YYYY-MM-DD",
      })
      .optional()
  ),
  to: z.preprocess(
    emptyToUndefined,
    z
      .string()
      .trim()
      .refine((v) => tryParseUtcDate(v) !== null, {
        message: "Format tanggal 'to' harus YYYY-MM-DD",
      })
      .optional()
  ),
});

export const checkinSchema = z.object({
  identityNumber: z
    .string({ required_error: "Nomor identitas wajib diisi" })
    .trim()
    .min(4, "Nomor identitas minimal 4 karakter")
    .max(50, "Nomor identitas maksimal 50 karakter"),
});

export const adminPaymentsQuerySchema = z.object({
  status: z.preprocess(
    emptyToUndefined,
    z.enum(["pending", "paid", "failed", "expired", "refunded"]).optional()
  ),
  search: z.preprocess(emptyToUndefined, z.string().trim().max(100).optional()),
});

export const createFaqSchema = z.object({
  category: z.string().trim().min(1).max(60).default("Umum"),
  question: z
    .string({ required_error: "Pertanyaan wajib diisi" })
    .trim()
    .min(4, "Pertanyaan minimal 4 karakter")
    .max(255, "Pertanyaan maksimal 255 karakter"),
  answer: z
    .string({ required_error: "Jawaban wajib diisi" })
    .trim()
    .min(4, "Jawaban minimal 4 karakter")
    .max(3000, "Jawaban maksimal 3000 karakter"),
  isActive: z.boolean().optional().default(true),
  sortOrder: z.coerce.number().int().min(0).max(9999).optional().default(0),
});

export const updateFaqSchema = z
  .object({
    category: z.string().trim().min(1).max(60).optional(),
    question: z.string().trim().min(4).max(255).optional(),
    answer: z.string().trim().min(4).max(3000).optional(),
    isActive: z.boolean().optional(),
    sortOrder: z.coerce.number().int().min(0).max(9999).optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: "Minimal satu field harus diubah",
  });

export const updateSettingsSchema = z.object({
  hostelName: z
    .string({ required_error: "Nama hostel wajib diisi" })
    .trim()
    .min(2)
    .max(120),
  address: z
    .string({ required_error: "Alamat wajib diisi" })
    .trim()
    .min(4)
    .max(500),
  phone: z
    .string({ required_error: "Telepon wajib diisi" })
    .trim()
    .min(6)
    .max(30),
  email: z
    .string({ required_error: "Email wajib diisi" })
    .trim()
    .email("Format email tidak valid")
    .max(120),
  description: z
    .string()
    .trim()
    .max(2000)
    .nullable()
    .optional()
    .transform((v) => (v === "" ? null : v ?? null)),
  checkinTime: z
    .string()
    .trim()
    .regex(/^\d{2}:\d{2}$/, "Format jam harus HH:MM"),
  checkoutTime: z
    .string()
    .trim()
    .regex(/^\d{2}:\d{2}$/, "Format jam harus HH:MM"),
  policies: z
    .string()
    .trim()
    .max(4000)
    .nullable()
    .optional()
    .transform((v) => (v === "" ? null : v ?? null)),
});

export const adminReportsQuerySchema = z
  .object({
    from: z.preprocess(
      emptyToUndefined,
      z
        .string()
        .trim()
        .refine((v) => tryParseUtcDate(v) !== null, {
          message: "Format tanggal 'from' harus YYYY-MM-DD",
        })
        .optional()
    ),
    to: z.preprocess(
      emptyToUndefined,
      z
        .string()
        .trim()
        .refine((v) => tryParseUtcDate(v) !== null, {
          message: "Format tanggal 'to' harus YYYY-MM-DD",
        })
        .optional()
    ),
  })
  .superRefine((data, ctx) => {
    if (data.from && data.to) {
      const f = tryParseUtcDate(data.from);
      const t = tryParseUtcDate(data.to);
      if (f && t && f.getTime() > t.getTime()) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["to"],
          message: "Tanggal akhir tidak boleh sebelum tanggal awal",
        });
      }
    }
  });

export const toggleReviewVisibilitySchema = z.object({
  isVisible: z.boolean({ required_error: "Status tampil wajib diisi" }),
});

export const rollbackVersionParamSchema = z.object({
  id: z.coerce.number().int().positive(),
  versionId: z.coerce.number().int().positive(),
});

export const bulkCsvRoomsSchema = z.object({
  csvContent: z.string({ required_error: "Konten CSV wajib diisi" }).min(5),
});

export type CreateRoomInput = z.infer<typeof createRoomSchema>;
export type UpdateRoomInput = z.infer<typeof updateRoomSchema>;
export type CreateFacilityInput = z.infer<typeof createFacilitySchema>;
export type UpdateFacilityInput = z.infer<typeof updateFacilitySchema>;
export type AdminReservationsQuery = z.infer<typeof adminReservationsQuerySchema>;
export type CheckinInput = z.infer<typeof checkinSchema>;
export type AdminPaymentsQuery = z.infer<typeof adminPaymentsQuerySchema>;
export type CreateFaqInput = z.infer<typeof createFaqSchema>;
export type UpdateFaqInput = z.infer<typeof updateFaqSchema>;
export type UpdateSettingsInput = z.infer<typeof updateSettingsSchema>;
export type AdminReportsQuery = z.infer<typeof adminReportsQuerySchema>;
export type ToggleReviewVisibilityInput = z.infer<
  typeof toggleReviewVisibilitySchema
>;
