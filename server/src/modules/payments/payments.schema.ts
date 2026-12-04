import { z } from "zod";

export const midtransWebhookSchema = z
  .object({
    order_id: z.string().trim().min(1, "order_id wajib diisi"),
    status_code: z.union([z.string(), z.number()]).transform((v) => String(v)),
    gross_amount: z.union([z.string(), z.number()]).transform((v) => String(v)),
    signature_key: z.string().trim().min(1, "signature_key wajib diisi"),
    transaction_status: z
      .string()
      .trim()
      .min(1, "transaction_status wajib diisi"),
    transaction_id: z.string().trim().optional(),
    fraud_status: z.string().trim().optional(),
    payment_type: z.string().trim().optional(),
    settlement_time: z.string().trim().optional(),
    transaction_time: z.string().trim().optional(),
  })
  .passthrough();

export const orderIdParamSchema = z.object({
  orderId: z
    .string()
    .trim()
    .min(4, "orderId tidak valid")
    .max(100, "orderId tidak valid"),
});

export type MidtransWebhookInput = z.infer<typeof midtransWebhookSchema>;
