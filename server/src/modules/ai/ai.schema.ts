import { z } from "zod";

export const chatRequestSchema = z.object({
  message: z
    .string({ required_error: "Pesan wajib diisi" })
    .trim()
    .min(1, "Pesan tidak boleh kosong")
    .max(1000, "Pesan maksimal 1000 karakter"),
  guestToken: z
    .string()
    .trim()
    .min(8, "Token sesi tidak valid")
    .max(80, "Token sesi tidak valid")
    .optional(),
});

export const sessionParamSchema = z.object({
  guestToken: z
    .string()
    .trim()
    .min(8, "Token sesi tidak valid")
    .max(80, "Token sesi tidak valid"),
});

export type ChatRequestInput = z.infer<typeof chatRequestSchema>;
