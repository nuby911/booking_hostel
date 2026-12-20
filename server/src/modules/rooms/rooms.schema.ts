import { z } from "zod";
import { diffDays, tryParseUtcDate } from "../../utils/date";

const emptyToUndefined = (val: unknown): unknown => {
  if (typeof val === "string" && val.trim() === "") {
    return undefined;
  }
  return val;
};

const parseQueryNumber = (val: unknown): unknown => {
  const normalized = emptyToUndefined(val);
  if (normalized === undefined) {
    return undefined;
  }
  if (typeof normalized === "number") {
    return normalized;
  }
  if (typeof normalized === "string") {
    const trimmed = normalized.trim();
    const num = Number(trimmed);
    return Number.isFinite(num) ? num : NaN;
  }
  return NaN;
};

const optionalDateQuerySchema = z.preprocess(
  emptyToUndefined,
  z
    .string({ invalid_type_error: "Format tanggal harus YYYY-MM-DD" })
    .trim()
    .refine((val) => tryParseUtcDate(val) !== null, {
      message: "Format tanggal harus YYYY-MM-DD",
    })
    .optional()
);

const facilitiesQuerySchema = z.preprocess(
  emptyToUndefined,
  z
    .string({ invalid_type_error: "Format fasilitas tidak valid" })
    .transform((raw, ctx): number[] => {
      const tokens = raw.split(",").map((token) => token.trim());
      if (tokens.some((token) => !/^\d+$/.test(token))) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message:
            "Facilities harus berupa daftar ID angka positif yang dipisahkan koma",
        });
        return z.NEVER;
      }

      const ids = tokens.map((token) => Number(token));
      if (ids.some((id) => !Number.isSafeInteger(id) || id <= 0)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "Facilities harus berupa ID angka positif yang valid",
        });
        return z.NEVER;
      }

      return [...new Set(ids)];
    })
    .optional()
);

export const listRoomsQuerySchema = z
  .object({
    checkIn: optionalDateQuerySchema,
    checkOut: optionalDateQuerySchema,
    guests: z.preprocess(
      parseQueryNumber,
      z
        .number({ invalid_type_error: "Jumlah tamu harus berupa angka" })
        .int("Jumlah tamu harus berupa bilangan bulat")
        .min(1, "Jumlah tamu minimal 1")
        .optional()
    ),
    minPrice: z.preprocess(
      parseQueryNumber,
      z
        .number({ invalid_type_error: "Harga minimum harus berupa angka" })
        .finite("Harga minimum tidak valid")
        .min(0, "Harga minimum tidak boleh negatif")
        .optional()
    ),
    maxPrice: z.preprocess(
      parseQueryNumber,
      z
        .number({ invalid_type_error: "Harga maksimum harus berupa angka" })
        .finite("Harga maksimum tidak valid")
        .min(0, "Harga maksimum tidak boleh negatif")
        .optional()
    ),
    facilities: facilitiesQuerySchema,
    sort: z.preprocess(
      emptyToUndefined,
      z.enum(["price_asc", "price_desc", "capacity_desc"]).optional()
    ),
  })
  .superRefine((data, ctx) => {
    if (data.checkIn && !data.checkOut) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["checkOut"],
        message: "Tanggal check-out wajib diisi jika check-in diisi",
      });
    } else if (!data.checkIn && data.checkOut) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["checkIn"],
        message: "Tanggal check-in wajib diisi jika check-out diisi",
      });
    } else if (data.checkIn && data.checkOut) {
      const checkInDate = tryParseUtcDate(data.checkIn);
      const checkOutDate = tryParseUtcDate(data.checkOut);
      if (
        checkInDate &&
        checkOutDate &&
        diffDays(checkInDate, checkOutDate) <= 0
      ) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["checkOut"],
          message: "Tanggal check-out harus setelah tanggal check-in",
        });
      }
    }

    if (
      data.minPrice !== undefined &&
      data.maxPrice !== undefined &&
      data.minPrice > data.maxPrice
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["minPrice"],
        message: "Harga minimum tidak boleh lebih besar dari harga maksimum",
      });
    }
  });

export const roomIdParamsSchema = z.object({
  id: z.preprocess((val) => {
    if (typeof val === "string" && /^\d+$/.test(val.trim())) {
      return Number(val.trim());
    }
    return NaN;
  }, z.number({ invalid_type_error: "ID kamar tidak valid" }).int("ID kamar tidak valid").positive("ID kamar harus lebih dari 0")),
});

export const roomAvailabilityQuerySchema = z
  .object({
    checkIn: z.preprocess(
      emptyToUndefined,
      z
        .string({ required_error: "Tanggal check-in wajib diisi" })
        .trim()
        .refine((val) => tryParseUtcDate(val) !== null, {
          message: "Format tanggal check-in harus YYYY-MM-DD",
        })
    ),
    checkOut: z.preprocess(
      emptyToUndefined,
      z
        .string({ required_error: "Tanggal check-out wajib diisi" })
        .trim()
        .refine((val) => tryParseUtcDate(val) !== null, {
          message: "Format tanggal check-out harus YYYY-MM-DD",
        })
    ),
  })
  .superRefine((data, ctx) => {
    const checkInDate = tryParseUtcDate(data.checkIn);
    const checkOutDate = tryParseUtcDate(data.checkOut);
    if (
      checkInDate &&
      checkOutDate &&
      diffDays(checkInDate, checkOutDate) <= 0
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["checkOut"],
        message: "Tanggal check-out harus setelah tanggal check-in",
      });
    }
  });

const MONTH_REGEX = /^\d{4}-(0[1-9]|1[0-2])$/;

export const roomCalendarQuerySchema = z.object({
  month: z.preprocess(
    emptyToUndefined,
    z
      .string({ invalid_type_error: "Format bulan harus YYYY-MM" })
      .trim()
      .regex(MONTH_REGEX, "Format bulan harus YYYY-MM")
      .optional()
  ),
});

export const searchRoomsQuerySchema = z.object({
  q: z.preprocess(emptyToUndefined, z.string().trim().max(120).optional()),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(10),
  guests: z.preprocess(
    parseQueryNumber,
    z.number().int().min(1).optional()
  ),
  maxPrice: z.preprocess(
    parseQueryNumber,
    z.number().finite().min(0).optional()
  ),
});

export type ListRoomsQuery = z.infer<typeof listRoomsQuerySchema>;
export type SearchRoomsQuery = z.infer<typeof searchRoomsQuerySchema>;
export type RoomIdParams = z.infer<typeof roomIdParamsSchema>;
export type RoomAvailabilityQuery = z.infer<typeof roomAvailabilityQuerySchema>;
export type RoomCalendarQuery = z.infer<typeof roomCalendarQuerySchema>;
