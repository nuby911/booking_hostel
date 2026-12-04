import crypto from "node:crypto";
import type { PaymentStatus, ReservationStatus } from "@prisma/client";
import { env } from "./env";
import { AppError } from "../middlewares/error.middleware";

export interface CreateSnapTransactionInput {
  orderId: string;
  grossAmount: number;
  expiryMinutes?: number;
  item: {
    id: string;
    name: string;
    price: number;
    quantity: number;
  };
  customer: {
    name: string;
    email: string;
    phone?: string | null;
  };
}

export interface CreateSnapTransactionResult {
  snapToken: string;
  paymentUrl: string;
}

export interface MidtransStatusPayload {
  order_id: string;
  status_code?: string;
  gross_amount?: string;
  transaction_id?: string;
  transaction_status: string;
  fraud_status?: string;
  payment_type?: string;
  settlement_time?: string;
  transaction_time?: string;
  signature_key?: string;
  [key: string]: unknown;
}

export interface MappedMidtransStatus {
  paymentStatus: PaymentStatus;
  reservationStatus: ReservationStatus;
}

export interface MidtransGateway {
  createSnapTransaction(
    input: CreateSnapTransactionInput
  ): Promise<CreateSnapTransactionResult>;
  getTransactionStatus(orderId: string): Promise<MidtransStatusPayload | null>;
  verifyWebhookSignature(payload: {
    order_id: string;
    status_code: string;
    gross_amount: string;
    signature_key: string;
  }): boolean;
}

export function mapMidtransStatus(
  transactionStatus: string,
  fraudStatus?: string
): MappedMidtransStatus {
  const normalized = transactionStatus.toLowerCase();
  const fraud = fraudStatus?.toLowerCase();

  if (normalized === "settlement") {
    return { paymentStatus: "paid", reservationStatus: "confirmed" };
  }

  if (normalized === "capture") {
    if (!fraud || fraud === "accept") {
      return { paymentStatus: "paid", reservationStatus: "confirmed" };
    }
    if (fraud === "challenge") {
      return { paymentStatus: "pending", reservationStatus: "pending_payment" };
    }
    return { paymentStatus: "failed", reservationStatus: "cancelled" };
  }

  if (normalized === "pending") {
    return { paymentStatus: "pending", reservationStatus: "pending_payment" };
  }

  if (normalized === "expire") {
    return { paymentStatus: "expired", reservationStatus: "expired" };
  }

  if (normalized === "refund" || normalized === "partial_refund") {
    return { paymentStatus: "refunded", reservationStatus: "cancelled" };
  }

  if (
    normalized === "deny" ||
    normalized === "cancel" ||
    normalized === "failure"
  ) {
    return { paymentStatus: "failed", reservationStatus: "cancelled" };
  }

  return { paymentStatus: "pending", reservationStatus: "pending_payment" };
}

export function computeMidtransSignature(
  orderId: string,
  statusCode: string,
  grossAmount: string,
  secretKey: string
): string {
  return crypto
    .createHash("sha512")
    .update(`${orderId}${statusCode}${grossAmount}${secretKey}`)
    .digest("hex");
}

function safeEqualHex(a: string, b: string): boolean {
  const bufA = Buffer.from(a.trim().toLowerCase(), "utf8");
  const bufB = Buffer.from(b.trim().toLowerCase(), "utf8");
  if (bufA.length === 0 || bufA.length !== bufB.length) {
    return false;
  }
  return crypto.timingSafeEqual(bufA, bufB);
}

export function createMidtransGateway(options?: {
  isProduction?: boolean;
  serverKey?: string;
  signatureKey?: string;
}): MidtransGateway {
  const isProduction = options?.isProduction ?? env.MIDTRANS_IS_PRODUCTION;
  const serverKey = options?.serverKey ?? env.MIDTRANS_SERVER_KEY;
  const signatureKey =
    options?.signatureKey ?? env.MIDTRANS_SIGNATURE_KEY ?? serverKey;

  const snapBaseUrl = isProduction
    ? "https://app.midtrans.com"
    : "https://app.sandbox.midtrans.com";
  const apiBaseUrl = isProduction
    ? "https://api.midtrans.com"
    : "https://api.sandbox.midtrans.com";

  function requireServerKey(): string {
    if (!serverKey) {
      throw new AppError(503, "Konfigurasi payment gateway belum tersedia");
    }
    return serverKey;
  }

  function buildAuthHeader(key: string): string {
    return `Basic ${Buffer.from(`${key}:`).toString("base64")}`;
  }

  return {
    async createSnapTransaction(
      input: CreateSnapTransactionInput
    ): Promise<CreateSnapTransactionResult> {
      const key = requireServerKey();
      const grossAmount = Math.round(input.grossAmount);
      const itemPrice = Math.round(input.item.price);
      const safeItemName = input.item.name.slice(0, 50);

      const body = {
        transaction_details: {
          order_id: input.orderId,
          gross_amount: grossAmount,
        },
        item_details: [
          {
            id: input.item.id.slice(0, 50),
            name: safeItemName,
            price: itemPrice,
            quantity: input.item.quantity,
          },
        ],
        customer_details: {
          first_name: input.customer.name.slice(0, 60),
          email: input.customer.email,
          ...(input.customer.phone ? { phone: input.customer.phone } : {}),
        },
        expiry: {
          unit: "minutes",
          duration: input.expiryMinutes ?? 30,
        },
      };

      const res = await fetch(`${snapBaseUrl}/snap/v1/transactions`, {
        method: "POST",
        headers: {
          Accept: "application/json",
          "Content-Type": "application/json",
          Authorization: buildAuthHeader(key),
        },
        body: JSON.stringify(body),
      });

      const data = (await res.json().catch(() => null)) as {
        token?: string;
        redirect_url?: string;
        error_messages?: string[];
      } | null;

      if (!res.ok || !data?.token || !data?.redirect_url) {
        const detail = data?.error_messages?.join("; ") || `HTTP ${res.status}`;
        throw new AppError(
          502,
          `Gagal membuat transaksi pembayaran (${detail})`
        );
      }

      return {
        snapToken: data.token,
        paymentUrl: data.redirect_url,
      };
    },

    async getTransactionStatus(
      orderId: string
    ): Promise<MidtransStatusPayload | null> {
      const key = requireServerKey();
      const res = await fetch(
        `${apiBaseUrl}/v2/${encodeURIComponent(orderId)}/status`,
        {
          method: "GET",
          headers: {
            Accept: "application/json",
            Authorization: buildAuthHeader(key),
          },
        }
      );

      const data = (await res.json().catch(() => null)) as
        | (MidtransStatusPayload & { status_message?: string })
        | null;

      if (res.status === 404 || data?.status_code === "404") {
        return null;
      }

      if (!res.ok || !data?.transaction_status) {
        const detail = data?.status_message || `HTTP ${res.status}`;
        throw new AppError(502, `Gagal memeriksa status pembayaran (${detail})`);
      }

      return data;
    },

    verifyWebhookSignature(payload: {
      order_id: string;
      status_code: string;
      gross_amount: string;
      signature_key: string;
    }): boolean {
      const keysToTry = [signatureKey, serverKey].filter(
        (k): k is string => Boolean(k && k.trim())
      );
      if (keysToTry.length === 0) {
        return false;
      }

      return keysToTry.some((k) => {
        const expected = computeMidtransSignature(
          payload.order_id,
          payload.status_code,
          payload.gross_amount,
          k
        );
        return safeEqualHex(expected, payload.signature_key);
      });
    },
  };
}
