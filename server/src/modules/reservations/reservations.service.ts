import type {
  PaymentStatus,
  PrismaClient,
  ReservationStatus,
} from "@prisma/client";
import {
  createEmailGateway,
  sendReservationETicketEmail,
  type EmailGateway,
} from "../../config/email";
import type { MidtransGateway } from "../../config/midtrans";
import type { AuthUser } from "../../middlewares/auth.middleware";
import { AppError } from "../../middlewares/error.middleware";
import { generateBookingCode, generateOrderId } from "../../utils/booking-code";
import { diffDays, formatUtcDate, parseUtcDate } from "../../utils/date";
import type { CreateReservationInput } from "./reservations.schema";

const PAYMENT_EXPIRY_MINUTES = 30;
const TX_OPTIONS = { maxWait: 10_000, timeout: 20_000 } as const;

export interface PaymentSummaryDto {
  id: number;
  provider: string;
  orderId: string;
  transactionId: string | null;
  amount: number;
  paymentMethod: string | null;
  status: PaymentStatus;
  snapToken: string | null;
  paymentUrl: string | null;
  expiredAt: string | null;
  paidAt: string | null;
  createdAt: string;
}

export interface ReservationRoomSummaryDto {
  id: number;
  roomNumber: string;
  name: string;
  slug: string;
  capacity: number;
  pricePerNight: number;
  primaryImage: string | null;
}

export interface ReservationItemDto {
  id: number;
  bookingCode: string;
  checkIn: string;
  checkOut: string;
  guestCount: number;
  totalNights: number;
  roomPrice: number;
  totalPrice: number;
  status: ReservationStatus;
  identityNumber: string | null;
  notes: string | null;
  expiresAt: string;
  checkedInAt: string | null;
  checkedOutAt: string | null;
  createdAt: string;
  room: ReservationRoomSummaryDto;
  latestPayment: PaymentSummaryDto | null;
  review: {
    id: number;
    rating: number;
    comment: string | null;
  } | null;
}

export interface ReservationDetailDto {
  reservation: {
    id: number;
    bookingCode: string;
    checkIn: string;
    checkOut: string;
    guestCount: number;
    totalNights: number;
    roomPrice: number;
    totalPrice: number;
    status: ReservationStatus;
    identityNumber: string | null;
    notes: string | null;
    expiresAt: string;
    checkedInAt: string | null;
    checkedOutAt: string | null;
    createdAt: string;
  };
  room: ReservationRoomSummaryDto;
  user: {
    id: number;
    name: string;
    email: string;
    phone: string | null;
  };
  payments: PaymentSummaryDto[];
  latestPayment: PaymentSummaryDto | null;
  hostelSettings: {
    hostelName: string;
    address: string;
    phone: string;
    email: string;
    checkinTime: string;
    checkoutTime: string;
    policies: string | null;
  } | null;
}

export interface CreateReservationResultDto {
  reservation: ReservationDetailDto["reservation"];
  payment: {
    id: number;
    orderId: string;
    amount: number;
    status: PaymentStatus;
    snapToken: string | null;
    paymentUrl: string | null;
    expiredAt: string | null;
  };
}

function toNumber(val: unknown): number {
  return Number(val);
}

function pickPrimaryImage(
  images: Array<{ imageUrl: string; isPrimary: boolean; sortOrder: number }>
): string | null {
  if (!images || images.length === 0) return null;
  const sorted = [...images].sort((a, b) => {
    if (a.isPrimary !== b.isPrimary) return a.isPrimary ? -1 : 1;
    return a.sortOrder - b.sortOrder;
  });
  return sorted[0]?.imageUrl ?? null;
}

function mapPayment(p: {
  id: number;
  provider: string;
  orderId: string;
  transactionId: string | null;
  amount: unknown;
  paymentMethod: string | null;
  status: PaymentStatus;
  snapToken: string | null;
  paymentUrl: string | null;
  expiredAt: Date | null;
  paidAt: Date | null;
  createdAt: Date;
}): PaymentSummaryDto {
  return {
    id: p.id,
    provider: p.provider,
    orderId: p.orderId,
    transactionId: p.transactionId,
    amount: toNumber(p.amount),
    paymentMethod: p.paymentMethod,
    status: p.status,
    snapToken: p.snapToken,
    paymentUrl: p.paymentUrl,
    expiredAt: p.expiredAt ? p.expiredAt.toISOString() : null,
    paidAt: p.paidAt ? p.paidAt.toISOString() : null,
    createdAt: p.createdAt.toISOString(),
  };
}

function sortPaymentsDesc<T extends { createdAt: Date; id: number }>(
  payments: T[]
): T[] {
  return [...payments].sort((a, b) => {
    const diff = b.createdAt.getTime() - a.createdAt.getTime();
    if (diff !== 0) return diff;
    return b.id - a.id;
  });
}

function mapReservationCore(r: {
  id: number;
  bookingCode: string;
  checkIn: Date;
  checkOut: Date;
  guestCount: number;
  totalNights: number;
  roomPrice: unknown;
  totalPrice: unknown;
  status: ReservationStatus;
  identityNumber: string | null;
  notes: string | null;
  expiresAt: Date;
  checkedInAt: Date | null;
  checkedOutAt: Date | null;
  createdAt: Date;
}): ReservationDetailDto["reservation"] {
  return {
    id: r.id,
    bookingCode: r.bookingCode,
    checkIn: formatUtcDate(r.checkIn),
    checkOut: formatUtcDate(r.checkOut),
    guestCount: r.guestCount,
    totalNights: r.totalNights,
    roomPrice: toNumber(r.roomPrice),
    totalPrice: toNumber(r.totalPrice),
    status: r.status,
    identityNumber: r.identityNumber,
    notes: r.notes,
    expiresAt: r.expiresAt.toISOString(),
    checkedInAt: r.checkedInAt ? r.checkedInAt.toISOString() : null,
    checkedOutAt: r.checkedOutAt ? r.checkedOutAt.toISOString() : null,
    createdAt: r.createdAt.toISOString(),
  };
}

export class ReservationsService {
  constructor(
    private readonly prisma: PrismaClient,
    private readonly midtrans: MidtransGateway,
    private readonly emailGateway: EmailGateway = createEmailGateway()
  ) {}

  private async expirePendingForFilter(
    where: { roomId?: number; userId?: number; id?: number },
    now: Date
  ): Promise<void> {
    const expiredReservations = await this.prisma.reservation.findMany({
      where: {
        ...where,
        status: "pending_payment",
        expiresAt: { lte: now },
      },
      select: { id: true },
    });

    if (expiredReservations.length === 0) return;

    const ids = expiredReservations.map((r) => r.id);

    await this.prisma.reservation.updateMany({
      where: {
        id: { in: ids },
        status: "pending_payment",
      },
      data: { status: "expired" },
    });

    await this.prisma.payment.updateMany({
      where: {
        reservationId: { in: ids },
        status: "pending",
      },
      data: { status: "expired" },
    });
  }

  async createReservation(
    userId: number,
    input: CreateReservationInput
  ): Promise<CreateReservationResultDto> {
    const checkInDate = parseUtcDate(input.checkIn);
    const checkOutDate = parseUtcDate(input.checkOut);
    const totalNights = diffDays(checkInDate, checkOutDate);
    const now = new Date();
    const expiresAt = new Date(
      now.getTime() + PAYMENT_EXPIRY_MINUTES * 60 * 1000
    );

    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, name: true, email: true, phone: true },
    });

    if (!user) {
      throw new AppError(404, "Pengguna tidak ditemukan");
    }

    const created = await this.prisma.$transaction(
      async (tx) => {
        let room: {
          id: number;
          status: string;
          roomNumber: string;
          name: string;
          capacity: number;
          pricePerNight: unknown;
        } | null = null;

        if (typeof tx.$queryRaw === "function") {
          const locked = await tx.$queryRaw<
            Array<{
              id: number;
              status: string;
              room_number?: string;
              name?: string;
              capacity?: number;
              price_per_night?: unknown;
            }>
          >`
            SELECT id, status, room_number, name, capacity, price_per_night
            FROM rooms
            WHERE id = ${input.roomId}
            FOR UPDATE
          `;
          if (!locked || locked.length === 0) {
            throw new AppError(404, "Kamar tidak ditemukan");
          }
          const row = locked[0];
          if (row.status !== "active") {
            throw new AppError(409, "Kamar sedang tidak tersedia");
          }
          if (
            row.room_number !== undefined &&
            row.name !== undefined &&
            row.capacity !== undefined &&
            row.price_per_night !== undefined
          ) {
            room = {
              id: row.id,
              status: row.status,
              roomNumber: row.room_number,
              name: row.name,
              capacity: Number(row.capacity),
              pricePerNight: row.price_per_night,
            };
          }
        }

        if (!room) {
          const fetched = await tx.room.findUnique({
            where: { id: input.roomId },
          });
          if (!fetched) {
            throw new AppError(404, "Kamar tidak ditemukan");
          }
          room = fetched;
        }

        if (room.status !== "active") {
          throw new AppError(409, "Kamar sedang tidak tersedia");
        }

        if (input.guestCount > room.capacity) {
          throw new AppError(
            400,
            `Jumlah tamu melebihi kapasitas kamar (maks. ${room.capacity} orang)`
          );
        }

        const conflict = await tx.reservation.findFirst({
          where: {
            roomId: input.roomId,
            checkIn: { lt: checkOutDate },
            checkOut: { gt: checkInDate },
            OR: [
              { status: { in: ["confirmed", "checked_in"] } },
              { status: "pending_payment", expiresAt: { gt: now } },
            ],
          },
          select: { id: true },
        });

        if (conflict) {
          throw new AppError(409, "Kamar sudah dipesan pada tanggal tersebut");
        }

        const unitPrice = toNumber(room.pricePerNight);
        const totalPrice = unitPrice * totalNights;
        const bookingCode = generateBookingCode(now);

        const reservation = await tx.reservation.create({
          data: {
            bookingCode,
            userId,
            roomId: room.id,
            checkIn: checkInDate,
            checkOut: checkOutDate,
            guestCount: input.guestCount,
            totalNights,
            roomPrice: unitPrice,
            totalPrice,
            status: "pending_payment",
            notes: input.notes ?? null,
            expiresAt,
          },
        });

        return { reservation, room, user, unitPrice, totalPrice };
      },
      TX_OPTIONS
    );

    const orderId = generateOrderId(created.reservation.bookingCode, 1);

    try {
      const snap = await this.midtrans.createSnapTransaction({
        orderId,
        grossAmount: created.totalPrice,
        expiryMinutes: PAYMENT_EXPIRY_MINUTES,
        item: {
          id: `ROOM-${created.room.roomNumber}`,
          name: `${created.room.name} (${totalNights} malam)`,
          price: created.unitPrice,
          quantity: totalNights,
        },
        customer: {
          name: created.user.name,
          email: created.user.email,
          phone: created.user.phone,
        },
      });

      const payment = await this.prisma.payment.create({
        data: {
          reservationId: created.reservation.id,
          provider: "midtrans",
          orderId,
          amount: created.totalPrice,
          status: "pending",
          snapToken: snap.snapToken,
          paymentUrl: snap.paymentUrl,
          expiredAt: expiresAt,
        },
      });

      return {
        reservation: mapReservationCore(created.reservation),
        payment: {
          id: payment.id,
          orderId: payment.orderId,
          amount: toNumber(payment.amount),
          status: payment.status,
          snapToken: payment.snapToken,
          paymentUrl: payment.paymentUrl,
          expiredAt: payment.expiredAt ? payment.expiredAt.toISOString() : null,
        },
      };
    } catch (err) {
      await this.prisma.reservation.update({
        where: { id: created.reservation.id },
        data: { status: "cancelled" },
      });

      if (err instanceof AppError) {
        throw err;
      }
      throw new AppError(502, "Gagal membuat transaksi pembayaran");
    }
  }

  async listMyReservations(
    userId: number,
    status?: ReservationStatus
  ): Promise<ReservationItemDto[]> {
    const now = new Date();
    await this.expirePendingForFilter({ userId }, now);

    const rows = await this.prisma.reservation.findMany({
      where: {
        userId,
        ...(status ? { status } : {}),
      },
      include: {
        room: {
          include: { images: true },
        },
        payments: true,
      },
      orderBy: { createdAt: "desc" },
    });

    const reservationIds = rows.map((r) => r.id);
    const reviews =
      reservationIds.length > 0
        ? await this.prisma.review.findMany({
            where: { reservationId: { in: reservationIds } },
            select: {
              id: true,
              reservationId: true,
              rating: true,
              comment: true,
            },
          })
        : [];
    const reviewByReservationId = new Map(
      reviews.map((rev) => [
        rev.reservationId,
        { id: rev.id, rating: rev.rating, comment: rev.comment },
      ])
    );

    return rows.map((r) => {
      const sortedPayments = sortPaymentsDesc(r.payments);
      const latest = sortedPayments[0] ? mapPayment(sortedPayments[0]) : null;
      return {
        ...mapReservationCore(r),
        room: {
          id: r.room.id,
          roomNumber: r.room.roomNumber,
          name: r.room.name,
          slug: r.room.slug,
          capacity: r.room.capacity,
          pricePerNight: toNumber(r.room.pricePerNight),
          primaryImage: pickPrimaryImage(r.room.images),
        },
        latestPayment: latest,
        review: reviewByReservationId.get(r.id) ?? null,
      };
    });
  }

  async getReservationByBookingCode(
    bookingCode: string,
    actor: AuthUser
  ): Promise<ReservationDetailDto> {
    const existing = await this.prisma.reservation.findUnique({
      where: { bookingCode },
      include: {
        room: { include: { images: true } },
        user: { select: { id: true, name: true, email: true, phone: true } },
        payments: true,
      },
    });

    if (!existing) {
      throw new AppError(404, "Reservasi tidak ditemukan");
    }

    if (existing.userId !== actor.id && actor.role !== "admin") {
      throw new AppError(403, "Anda tidak memiliki akses ke reservasi ini");
    }

    const now = new Date();
    let row = existing;
    if (
      existing.status === "pending_payment" &&
      existing.expiresAt.getTime() <= now.getTime()
    ) {
      await this.expirePendingForFilter({ id: existing.id }, now);
      const refreshed = await this.prisma.reservation.findUnique({
        where: { id: existing.id },
        include: {
          room: { include: { images: true } },
          user: { select: { id: true, name: true, email: true, phone: true } },
          payments: true,
        },
      });
      if (refreshed) row = refreshed;
    }

    const settings = await this.prisma.hostelSetting.findUnique({
      where: { id: 1 },
    });

    const payments = sortPaymentsDesc(row.payments).map(mapPayment);

    return {
      reservation: mapReservationCore(row),
      room: {
        id: row.room.id,
        roomNumber: row.room.roomNumber,
        name: row.room.name,
        slug: row.room.slug,
        capacity: row.room.capacity,
        pricePerNight: toNumber(row.room.pricePerNight),
        primaryImage: pickPrimaryImage(row.room.images),
      },
      user: {
        id: row.user.id,
        name: row.user.name,
        email: row.user.email,
        phone: row.user.phone,
      },
      payments,
      latestPayment: payments[0] ?? null,
      hostelSettings: settings
        ? {
            hostelName: settings.hostelName,
            address: settings.address,
            phone: settings.phone,
            email: settings.email,
            checkinTime: settings.checkinTime,
            checkoutTime: settings.checkoutTime,
            policies: settings.policies,
          }
        : null,
    };
  }

  async cancelReservation(
    reservationId: number,
    actor: AuthUser
  ): Promise<ReservationDetailDto["reservation"]> {
    const existing = await this.prisma.reservation.findUnique({
      where: { id: reservationId },
    });

    if (!existing) {
      throw new AppError(404, "Reservasi tidak ditemukan");
    }

    if (existing.userId !== actor.id && actor.role !== "admin") {
      throw new AppError(403, "Anda tidak memiliki akses ke reservasi ini");
    }

    if (existing.status !== "pending_payment") {
      throw new AppError(
        400,
        "Hanya reservasi menunggu pembayaran yang dapat dibatalkan"
      );
    }

    const updated = await this.prisma.$transaction(
      async (tx) => {
        const res = await tx.reservation.update({
          where: { id: existing.id },
          data: { status: "cancelled" },
        });

        await tx.payment.updateMany({
          where: { reservationId: existing.id, status: "pending" },
          data: { status: "failed" },
        });

        return res;
      },
      TX_OPTIONS
    );

    return mapReservationCore(updated);
  }

  async payReservation(
    reservationId: number,
    actor: AuthUser
  ): Promise<PaymentSummaryDto> {
    const existing = await this.prisma.reservation.findUnique({
      where: { id: reservationId },
      include: {
        room: true,
        user: { select: { id: true, name: true, email: true, phone: true } },
        payments: true,
      },
    });

    if (!existing) {
      throw new AppError(404, "Reservasi tidak ditemukan");
    }

    if (existing.userId !== actor.id && actor.role !== "admin") {
      throw new AppError(403, "Anda tidak memiliki akses ke reservasi ini");
    }

    const now = new Date();
    if (
      existing.status === "pending_payment" &&
      existing.expiresAt.getTime() <= now.getTime()
    ) {
      await this.expirePendingForFilter({ id: existing.id }, now);
      throw new AppError(400, "Batas waktu pembayaran telah berakhir");
    }

    if (existing.status !== "pending_payment") {
      throw new AppError(400, "Reservasi ini tidak menunggu pembayaran");
    }

    const sortedPayments = sortPaymentsDesc(existing.payments);
    const activePending = sortedPayments.find(
      (p) =>
        p.status === "pending" &&
        p.snapToken &&
        (!p.expiredAt || p.expiredAt.getTime() > now.getTime())
    );

    if (activePending) {
      return mapPayment(activePending);
    }

    const remainingMinutes = Math.max(
      1,
      Math.ceil((existing.expiresAt.getTime() - now.getTime()) / 60_000)
    );
    const attempt = existing.payments.length + 1;
    const orderId = generateOrderId(existing.bookingCode, attempt);
    const totalPrice = toNumber(existing.totalPrice);
    const roomPrice = toNumber(existing.roomPrice);

    const snap = await this.midtrans.createSnapTransaction({
      orderId,
      grossAmount: totalPrice,
      expiryMinutes: remainingMinutes,
      item: {
        id: `ROOM-${existing.room.roomNumber}`,
        name: `${existing.room.name} (${existing.totalNights} malam)`,
        price: roomPrice,
        quantity: existing.totalNights,
      },
      customer: {
        name: existing.user.name,
        email: existing.user.email,
        phone: existing.user.phone,
      },
    });

    const created = await this.prisma.payment.create({
      data: {
        reservationId: existing.id,
        provider: "midtrans",
        orderId,
        amount: totalPrice,
        status: "pending",
        snapToken: snap.snapToken,
        paymentUrl: snap.paymentUrl,
        expiredAt: existing.expiresAt,
      },
    });

    return mapPayment(created);
  }

  async resendETicketEmail(
    bookingCode: string,
    actor: AuthUser
  ): Promise<{ sentTo: string; delivered: boolean; provider: string }> {
    const reservation = await this.prisma.reservation.findUnique({
      where: { bookingCode },
      select: {
        id: true,
        userId: true,
        status: true,
      },
    });

    if (!reservation) {
      throw new AppError(404, "Reservasi tidak ditemukan");
    }

    if (reservation.userId !== actor.id && actor.role !== "admin") {
      throw new AppError(403, "Anda tidak memiliki akses ke reservasi ini");
    }

    const paidStatuses: ReservationStatus[] = [
      "confirmed",
      "checked_in",
      "completed",
    ];
    if (!paidStatuses.includes(reservation.status)) {
      throw new AppError(
        400,
        "E-tiket hanya dapat dikirim untuk reservasi yang sudah lunas"
      );
    }

    const sent = await sendReservationETicketEmail(
      this.prisma,
      this.emailGateway,
      reservation.id
    );

    if (!sent) {
      throw new AppError(500, "Gagal menyiapkan data e-tiket");
    }

    return {
      sentTo: sent.sentTo,
      delivered: sent.result.delivered,
      provider: sent.result.provider,
    };
  }
}
