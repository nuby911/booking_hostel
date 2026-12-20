import type {
  PaymentStatus,
  Prisma,
  PrismaClient,
  ReservationStatus,
} from "@prisma/client";
import {
  createEmailGateway,
  sendReservationETicketEmail,
  type EmailGateway,
} from "../../config/email";
import {
  mapMidtransStatus,
  type MidtransGateway,
  type MidtransStatusPayload,
} from "../../config/midtrans";
import type { AuthUser } from "../../middlewares/auth.middleware";
import { AppError } from "../../middlewares/error.middleware";
import { recordAuditLog } from "../../utils/security";
import { dispatchOutboundWebhook } from "../enterprise/integrations.service";
import type { MidtransWebhookInput } from "./payments.schema";

export interface PaymentStatusResultDto {
  orderId: string;
  bookingCode: string;
  paymentStatus: PaymentStatus;
  reservationStatus: ReservationStatus;
  paymentMethod: string | null;
  transactionId: string | null;
  paidAt: string | null;
  idempotent?: boolean;
}

function parsePaidAt(payload: MidtransStatusPayload): Date {
  const raw = payload.settlement_time || payload.transaction_time;
  if (raw) {
    const parsed = new Date(raw.includes("T") ? raw : raw.replace(" ", "T") + "+07:00");
    if (!Number.isNaN(parsed.getTime())) {
      return parsed;
    }
  }
  return new Date();
}

export class PaymentsService {
  constructor(
    private readonly prisma: PrismaClient,
    private readonly midtrans: MidtransGateway,
    private readonly emailGateway: EmailGateway = createEmailGateway()
  ) {}

  private async applyMidtransPayload(
    payment: {
      id: number;
      orderId: string;
      reservationId: number;
      status: PaymentStatus;
      paymentMethod: string | null;
      transactionId: string | null;
      paidAt: Date | null;
      reservation: {
        id: number;
        bookingCode: string;
        status: ReservationStatus;
      };
    },
    payload: MidtransStatusPayload
  ): Promise<PaymentStatusResultDto> {
    const mapped = mapMidtransStatus(
      payload.transaction_status,
      payload.fraud_status
    );

    // Idempotent: once paid, ignore duplicate/stale notifications unless refunded
    if (payment.status === "paid" && mapped.paymentStatus !== "refunded") {
      return {
        orderId: payment.orderId,
        bookingCode: payment.reservation.bookingCode,
        paymentStatus: payment.status,
        reservationStatus: payment.reservation.status,
        paymentMethod: payment.paymentMethod,
        transactionId: payment.transactionId,
        paidAt: payment.paidAt ? payment.paidAt.toISOString() : null,
        idempotent: true,
      };
    }

    const paidAt =
      mapped.paymentStatus === "paid"
        ? payment.paidAt ?? parsePaidAt(payload)
        : payment.paidAt;

    // Never downgrade active stay or completed stay on delayed/stale webhook
    const protectedStatuses: ReservationStatus[] = ["checked_in", "completed"];
    const nextReservationStatus: ReservationStatus =
      protectedStatuses.includes(payment.reservation.status) &&
      mapped.paymentStatus !== "refunded"
        ? payment.reservation.status
        : mapped.reservationStatus;

    const result = await this.prisma.$transaction(async (tx) => {
      const updatedPayment = await tx.payment.update({
        where: { id: payment.id },
        data: {
          status: mapped.paymentStatus,
          transactionId: payload.transaction_id ?? payment.transactionId,
          paymentMethod: payload.payment_type ?? payment.paymentMethod,
          paidAt,
          rawPayload: payload as unknown as Prisma.InputJsonValue,
        },
      });

      const updatedReservation =
        nextReservationStatus !== payment.reservation.status
          ? await tx.reservation.update({
              where: { id: payment.reservationId },
              data: { status: nextReservationStatus },
            })
          : payment.reservation;

      return { updatedPayment, updatedReservation };
    }, { maxWait: 10_000, timeout: 20_000 });

    if (payment.status !== "paid" && result.updatedPayment.status === "paid") {
      try {
        await sendReservationETicketEmail(
          this.prisma,
          this.emailGateway,
          payment.reservationId,
          result.updatedPayment.paymentMethod
        );
      } catch (err) {
        console.error(
          "[PaymentsService] Gagal mengirim email e-tiket setelah pembayaran:",
          err
        );
      }

      void recordAuditLog(this.prisma, {
        tableName: "payments",
        recordId: result.updatedPayment.id,
        action: "UPDATE",
        oldData: { status: payment.status },
        newData: {
          status: "paid",
          orderId: result.updatedPayment.orderId,
          bookingCode: payment.reservation.bookingCode,
        },
      }).catch(() => {});

      void dispatchOutboundWebhook(this.prisma, "payment.paid", {
        orderId: result.updatedPayment.orderId,
        bookingCode: payment.reservation.bookingCode,
        paymentMethod: result.updatedPayment.paymentMethod,
        paidAt: result.updatedPayment.paidAt?.toISOString() ?? null,
      }).catch(() => {});
    }

    return {
      orderId: result.updatedPayment.orderId,
      bookingCode: payment.reservation.bookingCode,
      paymentStatus: result.updatedPayment.status,
      reservationStatus: result.updatedReservation.status,
      paymentMethod: result.updatedPayment.paymentMethod,
      transactionId: result.updatedPayment.transactionId,
      paidAt: result.updatedPayment.paidAt
        ? result.updatedPayment.paidAt.toISOString()
        : null,
      idempotent: false,
    };
  }

  async handleWebhook(
    payload: MidtransWebhookInput
  ): Promise<PaymentStatusResultDto> {
    const valid = this.midtrans.verifyWebhookSignature({
      order_id: payload.order_id,
      status_code: payload.status_code,
      gross_amount: payload.gross_amount,
      signature_key: payload.signature_key,
    });

    if (!valid) {
      throw new AppError(403, "Signature notifikasi tidak valid");
    }

    // Midtrans Sandbox Dashboard sends signed "payment_notif_test_*" probes when saving Notification URL
    if (/^payment_notif_test_/i.test(payload.order_id)) {
      return {
        orderId: payload.order_id,
        bookingCode: "TEST-NOTIFICATION",
        paymentStatus: "pending",
        reservationStatus: "pending_payment",
        paymentMethod: payload.payment_type ?? null,
        transactionId: payload.transaction_id ?? null,
        paidAt: null,
        idempotent: true,
      };
    }

    const payment = await this.prisma.payment.findUnique({
      where: { orderId: payload.order_id },
      include: {
        reservation: {
          select: { id: true, bookingCode: true, status: true },
        },
      },
    });

    if (!payment) {
      throw new AppError(404, "Transaksi pembayaran tidak ditemukan");
    }

    return this.applyMidtransPayload(payment, payload);
  }

  async syncPaymentStatus(
    orderId: string,
    actor: AuthUser
  ): Promise<PaymentStatusResultDto> {
    const payment = await this.prisma.payment.findUnique({
      where: { orderId },
      include: {
        reservation: {
          select: { id: true, userId: true, bookingCode: true, status: true, expiresAt: true },
        },
      },
    });

    if (!payment) {
      throw new AppError(404, "Transaksi pembayaran tidak ditemukan");
    }

    if (payment.reservation.userId !== actor.id && actor.role !== "admin") {
      throw new AppError(403, "Anda tidak memiliki akses ke transaksi ini");
    }

    const remoteStatus = await this.midtrans.getTransactionStatus(orderId);

    // 404 from Midtrans means Snap popup opened but user hasn't picked a payment method yet
    if (!remoteStatus) {
      const now = new Date();
      if (
        payment.reservation.status === "pending_payment" &&
        payment.reservation.expiresAt.getTime() <= now.getTime()
      ) {
        await this.prisma.$transaction(async (tx) => {
          await tx.payment.update({
            where: { id: payment.id },
            data: { status: "expired" },
          });
          await tx.reservation.update({
            where: { id: payment.reservationId },
            data: { status: "expired" },
          });
        }, { maxWait: 10_000, timeout: 20_000 });

        return {
          orderId: payment.orderId,
          bookingCode: payment.reservation.bookingCode,
          paymentStatus: "expired",
          reservationStatus: "expired",
          paymentMethod: payment.paymentMethod,
          transactionId: payment.transactionId,
          paidAt: null,
        };
      }

      return {
        orderId: payment.orderId,
        bookingCode: payment.reservation.bookingCode,
        paymentStatus: payment.status,
        reservationStatus: payment.reservation.status,
        paymentMethod: payment.paymentMethod,
        transactionId: payment.transactionId,
        paidAt: payment.paidAt ? payment.paidAt.toISOString() : null,
      };
    }

    return this.applyMidtransPayload(payment, remoteStatus);
  }
}
