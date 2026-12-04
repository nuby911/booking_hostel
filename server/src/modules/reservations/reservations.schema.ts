import { z } from "zod";
import { diffDays, tryParseUtcDate } from "../../utils/date";

export const RESERVATION_STATUS_VALUES = [
  "pending_payment",
  "confirmed",
  "checked_in",
  "completed",
  "cancelled",
  "expired",
] as const;

export const createReservationSchema = z
  .object({
    roomId: z.coerce
      .number()
      .int("ID kamar tidak valid")
      .positive("ID kamar tidak valid"),
    checkIn: z
      .string({ required_error: "Tanggal check-in wajib diisi" })
      .trim()
      .refine((v) => tryParseUtcDate(v) !== null, {
        message: "Format tanggal check-in harus YYYY-MM-DD",
      }),
    checkOut: z
      .string({ required_error: "Tanggal check-out wajib diisi" })
      .trim()
      .refine((v) => tryParseUtcDate(v) !== null, {
        message: "Format tanggal check-out harus YYYY-MM-DD",
      }),
    guestCount: z.coerce
      .number()
      .int("Jumlah tamu harus bilangan bulat")
      .min(1, "Jumlah tamu minimal 1"),
    notes: z
      .string()
      .trim()
      .max(500, "Catatan maksimal 500 karakter")
      .optional()
      .transform((v) => (v === "" ? undefined : v)),
  })
  .superRefine((data, ctx) => {
    const checkInDate = tryParseUtcDate(data.checkIn);
    const checkOutDate = tryParseUtcDate(data.checkOut);
    if (!checkInDate || !checkOutDate) {
      return;
    }

    const now = new Date();
    const todayUtc = new Date(
      Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())
    );

    if (checkInDate.getTime() < todayUtc.getTime()) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["checkIn"],
        message: "Tanggal check-in minimal hari ini",
      });
    }

    const nights = diffDays(checkInDate, checkOutDate);
    if (nights <= 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["checkOut"],
        message: "Tanggal check-out harus setelah check-in",
      });
    } else if (nights > 60) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["checkOut"],
        message: "Durasi menginap maksimal 60 malam",
      });
    }
  });

export const listMyReservationsQuerySchema = z.object({
  status: z
    .preprocess(
      (v) => (typeof v === "string" && v.trim() === "" ? undefined : v),
      z.enum(RESERVATION_STATUS_VALUES).optional()
    ),
});

export const bookingCodeParamSchema = z.object({
  bookingCode: z
    .string()
    .trim()
    .min(4, "Kode booking tidak valid")
    .max(40, "Kode booking tidak valid"),
});

export const reservationIdParamSchema = z.object({
  id: z.coerce
    .number()
    .int("ID reservasi tidak valid")
    .positive("ID reservasi tidak valid"),
});

export type CreateReservationInput = z.infer<typeof createReservationSchema>;
export type ListMyReservationsQuery = z.infer<
  typeof listMyReservationsQuerySchema
>;
