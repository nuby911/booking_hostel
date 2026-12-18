import type { PrismaClient } from "@prisma/client";
import { AppError } from "../../middlewares/error.middleware";
import type { CreateReviewInput } from "./reviews.schema";

export interface RoomReviewItemDto {
  id: number;
  rating: number;
  comment: string | null;
  guestName: string;
  createdAt: string;
}

export interface RoomReviewsResponseDto {
  roomId: number;
  averageRating: number | null;
  reviewCount: number;
  distribution: {
    1: number;
    2: number;
    3: number;
    4: number;
    5: number;
  };
  reviews: RoomReviewItemDto[];
}

export interface CreatedReviewDto {
  id: number;
  reservationId: number;
  roomId: number;
  rating: number;
  comment: string | null;
  createdAt: string;
}

export class ReviewsService {
  constructor(private readonly prisma: PrismaClient) {}

  async getRoomReviews(roomId: number): Promise<RoomReviewsResponseDto> {
    const room = await this.prisma.room.findUnique({
      where: { id: roomId },
      select: { id: true },
    });

    if (!room) {
      throw new AppError(404, "Kamar tidak ditemukan");
    }

    const rows = await this.prisma.review.findMany({
      where: {
        roomId,
        isVisible: true,
      },
      include: {
        user: {
          select: { name: true },
        },
      },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    });

    const distribution = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
    let sum = 0;

    for (const r of rows) {
      sum += r.rating;
      if (r.rating >= 1 && r.rating <= 5) {
        distribution[r.rating as 1 | 2 | 3 | 4 | 5] += 1;
      }
    }

    const reviewCount = rows.length;
    const averageRating =
      reviewCount > 0 ? Math.round((sum / reviewCount) * 10) / 10 : null;

    return {
      roomId,
      averageRating,
      reviewCount,
      distribution,
      reviews: rows.map((r) => ({
        id: r.id,
        rating: r.rating,
        comment: r.comment,
        guestName: r.user?.name ?? "Tamu HOSTELIA",
        createdAt: r.createdAt.toISOString(),
      })),
    };
  }

  async createReview(
    userId: number,
    input: CreateReviewInput
  ): Promise<CreatedReviewDto> {
    const reservation = await this.prisma.reservation.findUnique({
      where: { id: input.reservationId },
      select: {
        id: true,
        userId: true,
        roomId: true,
        status: true,
      },
    });

    if (!reservation) {
      throw new AppError(404, "Reservasi tidak ditemukan");
    }

    if (reservation.userId !== userId) {
      throw new AppError(403, "Anda tidak memiliki akses ke reservasi ini");
    }

    if (reservation.status !== "completed") {
      throw new AppError(
        400,
        "Ulasan hanya dapat ditulis setelah menginap selesai"
      );
    }

    const existing = await this.prisma.review.findUnique({
      where: { reservationId: reservation.id },
      select: { id: true },
    });

    if (existing) {
      throw new AppError(409, "Reservasi ini sudah memiliki ulasan");
    }

    const created = await this.prisma.review.create({
      data: {
        reservationId: reservation.id,
        userId,
        roomId: reservation.roomId,
        rating: input.rating,
        comment: input.comment ?? null,
        isVisible: true,
      },
    });

    return {
      id: created.id,
      reservationId: created.reservationId,
      roomId: created.roomId,
      rating: created.rating,
      comment: created.comment,
      createdAt: created.createdAt.toISOString(),
    };
  }
}
