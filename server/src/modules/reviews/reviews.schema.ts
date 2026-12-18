import { z } from "zod";

const optionalCommentSchema = z.preprocess((val) => {
  if (val === undefined || val === null) return null;
  if (typeof val === "string") {
    const trimmed = val.trim();
    return trimmed === "" ? null : trimmed;
  }
  return val;
}, z.string({ invalid_type_error: "Komentar harus berupa teks" }).max(1000, "Komentar maksimal 1000 karakter").nullable().optional());

export const createReviewSchema = z.object({
  reservationId: z.coerce
    .number({ invalid_type_error: "ID reservasi tidak valid" })
    .int("ID reservasi harus bilangan bulat")
    .positive("ID reservasi tidak valid"),
  rating: z.coerce
    .number({ invalid_type_error: "Rating harus berupa angka" })
    .int("Rating harus bilangan bulat")
    .min(1, "Rating minimal 1 bintang")
    .max(5, "Rating maksimal 5 bintang"),
  comment: optionalCommentSchema,
});

export const roomReviewsParamsSchema = z.object({
  id: z.preprocess((val) => {
    if (typeof val === "string" && /^\d+$/.test(val.trim())) {
      return Number(val.trim());
    }
    return NaN;
  }, z.number({ invalid_type_error: "ID kamar tidak valid" }).int("ID kamar tidak valid").positive("ID kamar harus lebih dari 0")),
});

export type CreateReviewInput = z.infer<typeof createReviewSchema>;
export type RoomReviewsParams = z.infer<typeof roomReviewsParamsSchema>;
