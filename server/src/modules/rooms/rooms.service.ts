import type {
  Prisma,
  PrismaClient,
  ReservationStatus,
  RoomStatus,
} from "@prisma/client";
import { AppError } from "../../middlewares/error.middleware";
import {
  diffDays,
  formatUtcDate,
  hasDateOverlap,
  parseUtcDate,
} from "../../utils/date";
import type {
  ListRoomsQuery,
  SearchRoomsQuery,
} from "./rooms.schema";

const ROOM_SEARCH_CACHE = new WeakMap<
  PrismaClient,
  Map<string, { expiresAt: number; data: unknown }>
>();

export interface RoomImageDto {
  id: number;
  imageUrl: string;
  isPrimary: boolean;
  sortOrder: number;
}

export interface RoomFacilityDto {
  id: number;
  name: string;
  icon: string;
}

export interface RoomListItemDto {
  id: number;
  roomNumber: string;
  name: string;
  slug: string;
  capacity: number;
  pricePerNight: number;
  status: RoomStatus;
  primaryImage: string | null;
  images: RoomImageDto[];
  facilities: RoomFacilityDto[];
  available: boolean;
  averageRating: number | null;
  reviewCount: number;
}

export interface RoomDetailDto {
  id: number;
  roomNumber: string;
  name: string;
  slug: string;
  description: string | null;
  capacity: number;
  pricePerNight: number;
  status: RoomStatus;
  primaryImage: string | null;
  images: RoomImageDto[];
  facilities: RoomFacilityDto[];
  averageRating: number | null;
  reviewCount: number;
}

export interface RoomAvailabilityDto {
  available: boolean;
  totalNights: number;
  pricePerNight: number;
  totalPrice: number;
}

export interface RoomCalendarRangeDto {
  checkIn: string;
  checkOut: string;
}

export interface RoomCalendarDto {
  roomId: number;
  roomStatus: RoomStatus;
  month: string;
  bookedDates: string[];
  bookedRanges: RoomCalendarRangeDto[];
}

function isBlockingReservation(
  reservation: { status: ReservationStatus; expiresAt: Date },
  now: Date
): boolean {
  if (
    reservation.status === "confirmed" ||
    reservation.status === "checked_in"
  ) {
    return true;
  }

  return (
    reservation.status === "pending_payment" &&
    reservation.expiresAt.getTime() > now.getTime()
  );
}

function mapImages(
  images: Array<{
    id: number;
    imageUrl: string;
    isPrimary: boolean;
    sortOrder: number;
  }>
): { primaryImage: string | null; images: RoomImageDto[] } {
  const sorted = [...images]
    .sort((a, b) => {
      if (a.isPrimary !== b.isPrimary) {
        return a.isPrimary ? -1 : 1;
      }
      if (a.sortOrder !== b.sortOrder) {
        return a.sortOrder - b.sortOrder;
      }
      return a.id - b.id;
    })
    .map((img) => ({
      id: img.id,
      imageUrl: img.imageUrl,
      isPrimary: img.isPrimary,
      sortOrder: img.sortOrder,
    }));

  const primaryImage =
    sorted.find((img) => img.isPrimary)?.imageUrl ??
    sorted[0]?.imageUrl ??
    null;

  return { primaryImage, images: sorted };
}

function mapFacilities(
  roomFacilities: Array<{
    facility: { id: number; name: string; icon: string };
  }>
): RoomFacilityDto[] {
  return roomFacilities
    .map((rf) => ({
      id: rf.facility.id,
      name: rf.facility.name,
      icon: rf.facility.icon,
    }))
    .sort((a, b) => a.id - b.id);
}

function buildOrderBy(
  sort?: ListRoomsQuery["sort"]
): Prisma.RoomOrderByWithRelationInput | Prisma.RoomOrderByWithRelationInput[] {
  switch (sort) {
    case "price_asc":
      return { pricePerNight: "asc" };
    case "price_desc":
      return { pricePerNight: "desc" };
    case "capacity_desc":
      return [{ capacity: "desc" }, { pricePerNight: "asc" }];
    default:
      return { roomNumber: "asc" };
  }
}

export class RoomsService {
  constructor(private readonly prisma: PrismaClient) {}

  private async getRoomRatingStats(
    roomIds: number[]
  ): Promise<Map<number, { averageRating: number | null; reviewCount: number }>> {
    const map = new Map<
      number,
      { averageRating: number | null; reviewCount: number }
    >();
    if (roomIds.length === 0) return map;

    const visibleReviews = await this.prisma.review.findMany({
      where: {
        roomId: { in: roomIds },
        isVisible: true,
      },
      select: {
        roomId: true,
        rating: true,
      },
    });

    const sums = new Map<number, { sum: number; count: number }>();
    for (const r of visibleReviews) {
      const current = sums.get(r.roomId) ?? { sum: 0, count: 0 };
      current.sum += r.rating;
      current.count += 1;
      sums.set(r.roomId, current);
    }

    for (const [roomId, acc] of sums.entries()) {
      map.set(roomId, {
        averageRating: Math.round((acc.sum / acc.count) * 10) / 10,
        reviewCount: acc.count,
      });
    }

    return map;
  }

  async listRooms(query: ListRoomsQuery): Promise<RoomListItemDto[]> {
    const where: Prisma.RoomWhereInput = {
      status: "active",
      deletedAt: null,
    };

    if (query.guests !== undefined) {
      where.capacity = { gte: query.guests };
    }

    if (query.minPrice !== undefined || query.maxPrice !== undefined) {
      where.pricePerNight = {
        ...(query.minPrice !== undefined ? { gte: query.minPrice } : {}),
        ...(query.maxPrice !== undefined ? { lte: query.maxPrice } : {}),
      };
    }

    if (query.facilities && query.facilities.length > 0) {
      where.AND = query.facilities.map((facilityId) => ({
        facilities: {
          some: { facilityId },
        },
      }));
    }

    const rooms = await this.prisma.room.findMany({
      where,
      include: {
        images: {
          orderBy: [{ isPrimary: "desc" }, { sortOrder: "asc" }],
        },
        facilities: {
          include: {
            facility: true,
          },
        },
      },
      orderBy: buildOrderBy(query.sort),
    });

    const unavailableRoomIds = new Set<number>();

    if (query.checkIn && query.checkOut && rooms.length > 0) {
      const checkInDate = parseUtcDate(query.checkIn);
      const checkOutDate = parseUtcDate(query.checkOut);
      const now = new Date();

      const blockingReservations = await this.prisma.reservation.findMany({
        where: {
          roomId: { in: rooms.map((room) => room.id) },
          checkIn: { lt: checkOutDate },
          checkOut: { gt: checkInDate },
          OR: [
            { status: { in: ["confirmed", "checked_in"] } },
            { status: "pending_payment", expiresAt: { gt: now } },
          ],
        },
        select: {
          roomId: true,
          checkIn: true,
          checkOut: true,
          status: true,
          expiresAt: true,
        },
      });

      for (const reservation of blockingReservations) {
        if (
          isBlockingReservation(reservation, now) &&
          hasDateOverlap(
            reservation.checkIn,
            reservation.checkOut,
            checkInDate,
            checkOutDate
          )
        ) {
          unavailableRoomIds.add(reservation.roomId);
        }
      }
    }

    const ratingStats = await this.getRoomRatingStats(
      rooms.map((room) => room.id)
    );

    return rooms.map((room) => {
      const { primaryImage, images } = mapImages(room.images);
      const facilities = mapFacilities(room.facilities);
      const stats = ratingStats.get(room.id) ?? {
        averageRating: null,
        reviewCount: 0,
      };

      return {
        id: room.id,
        roomNumber: room.roomNumber,
        name: room.name,
        slug: room.slug,
        capacity: room.capacity,
        pricePerNight: Number(room.pricePerNight),
        status: room.status,
        primaryImage,
        images,
        facilities,
        available: !unavailableRoomIds.has(room.id),
        averageRating: stats.averageRating,
        reviewCount: stats.reviewCount,
      };
    });
  }

  async getRoomById(id: number): Promise<RoomDetailDto> {
    const room = await this.prisma.room.findUnique({
      where: { id },
      include: {
        images: {
          orderBy: [{ isPrimary: "desc" }, { sortOrder: "asc" }],
        },
        facilities: {
          include: {
            facility: true,
          },
        },
      },
    });

    if (!room || room.deletedAt) {
      throw new AppError(404, "Kamar tidak ditemukan");
    }

    const { primaryImage, images } = mapImages(room.images);
    const facilities = mapFacilities(room.facilities);
    const ratingStats = await this.getRoomRatingStats([room.id]);
    const stats = ratingStats.get(room.id) ?? {
      averageRating: null,
      reviewCount: 0,
    };

    return {
      id: room.id,
      roomNumber: room.roomNumber,
      name: room.name,
      slug: room.slug,
      description: room.description,
      capacity: room.capacity,
      pricePerNight: Number(room.pricePerNight),
      status: room.status,
      primaryImage,
      images,
      facilities,
      averageRating: stats.averageRating,
      reviewCount: stats.reviewCount,
    };
  }

  /**
   * Ranked Full-Text Search with server-side pagination and 15-second per-client TTL cache.
   */
  async searchRoomsPaginated(query: SearchRoomsQuery) {
    const cacheKey = JSON.stringify(query);
    let clientCache = ROOM_SEARCH_CACHE.get(this.prisma);
    if (!clientCache) {
      clientCache = new Map();
      ROOM_SEARCH_CACHE.set(this.prisma, clientCache);
    }
    const hit = clientCache.get(cacheKey);
    if (hit && hit.expiresAt > Date.now()) {
      return { ...(hit.data as Record<string, unknown>), cached: true };
    }

    const baseRooms = await this.listRooms({
      guests: query.guests,
      maxPrice: query.maxPrice,
    });

    const tokens = (query.q ?? "")
      .toLowerCase()
      .split(/\s+/)
      .filter((t) => t.length >= 2);

    const ranked = baseRooms
      .map((room) => {
        if (tokens.length === 0) return { room, score: 1 };
        const facText = room.facilities.map((f) => f.name).join(" ").toLowerCase();
        const titleText = `${room.name} ${room.roomNumber}`.toLowerCase();
        let score = 0;
        for (const t of tokens) {
          if (titleText.includes(t)) score += 3;
          if (facText.includes(t)) score += 2;
          if (room.slug.toLowerCase().includes(t)) score += 1;
        }
        return { room, score };
      })
      .filter((entry) => tokens.length === 0 || entry.score > 0)
      .sort((a, b) => b.score - a.score || a.room.pricePerNight - b.room.pricePerNight);

    const total = ranked.length;
    const totalPages = Math.max(1, Math.ceil(total / query.limit));
    const offset = (query.page - 1) * query.limit;
    const items = ranked.slice(offset, offset + query.limit).map((e) => ({
      ...e.room,
      relevanceScore: e.score,
    }));

    const result = {
      items,
      pagination: {
        page: query.page,
        limit: query.limit,
        total,
        totalPages,
      },
      cached: false,
    };

    clientCache.set(cacheKey, { expiresAt: Date.now() + 15_000, data: result });
    return result;
  }

  async checkAvailability(
    id: number,
    checkIn: string,
    checkOut: string
  ): Promise<RoomAvailabilityDto> {
    const room = await this.prisma.room.findUnique({
      where: { id },
      select: {
        id: true,
        status: true,
        pricePerNight: true,
        deletedAt: true,
      },
    });

    if (!room || room.deletedAt) {
      throw new AppError(404, "Kamar tidak ditemukan");
    }

    const checkInDate = parseUtcDate(checkIn);
    const checkOutDate = parseUtcDate(checkOut);
    const totalNights = diffDays(checkInDate, checkOutDate);
    const pricePerNight = Number(room.pricePerNight);
    const totalPrice = pricePerNight * totalNights;

    if (room.status !== "active") {
      return {
        available: false,
        totalNights,
        pricePerNight,
        totalPrice,
      };
    }

    const now = new Date();
    const reservations = await this.prisma.reservation.findMany({
      where: {
        roomId: id,
        checkIn: { lt: checkOutDate },
        checkOut: { gt: checkInDate },
        OR: [
          { status: { in: ["confirmed", "checked_in"] } },
          { status: "pending_payment", expiresAt: { gt: now } },
        ],
      },
      select: {
        id: true,
        checkIn: true,
        checkOut: true,
        status: true,
        expiresAt: true,
      },
    });

    const hasConflict = reservations.some(
      (reservation) =>
        isBlockingReservation(reservation, now) &&
        hasDateOverlap(
          reservation.checkIn,
          reservation.checkOut,
          checkInDate,
          checkOutDate
        )
    );

    return {
      available: !hasConflict,
      totalNights,
      pricePerNight,
      totalPrice,
    };
  }

  async getRoomCalendar(id: number, month?: string): Promise<RoomCalendarDto> {
    const room = await this.prisma.room.findUnique({
      where: { id },
      select: {
        id: true,
        status: true,
        deletedAt: true,
      },
    });

    if (!room || room.deletedAt) {
      throw new AppError(404, "Kamar tidak ditemukan");
    }

    const now = new Date();
    let year: number;
    let monthIndex: number;

    if (month) {
      const [yStr, mStr] = month.split("-");
      year = Number(yStr);
      monthIndex = Number(mStr) - 1;
    } else {
      year = now.getUTCFullYear();
      monthIndex = now.getUTCMonth();
    }

    const resolvedMonth = `${year}-${String(monthIndex + 1).padStart(2, "0")}`;
    const monthStart = new Date(Date.UTC(year, monthIndex, 1));
    const nextMonthStart = new Date(Date.UTC(year, monthIndex + 1, 1));

    const reservations = await this.prisma.reservation.findMany({
      where: {
        roomId: id,
        checkIn: { lt: nextMonthStart },
        checkOut: { gt: monthStart },
        OR: [
          { status: { in: ["confirmed", "checked_in"] } },
          { status: "pending_payment", expiresAt: { gt: now } },
        ],
      },
      select: {
        checkIn: true,
        checkOut: true,
        status: true,
        expiresAt: true,
      },
      orderBy: { checkIn: "asc" },
    });

    const activeReservations = reservations.filter(
      (reservation) =>
        isBlockingReservation(reservation, now) &&
        hasDateOverlap(
          reservation.checkIn,
          reservation.checkOut,
          monthStart,
          nextMonthStart
        )
    );

    const bookedDateSet = new Set<string>();
    const bookedRanges: RoomCalendarRangeDto[] = [];
    const monthStartTs = monthStart.getTime();
    const nextMonthStartTs = nextMonthStart.getTime();
    const MS_PER_DAY = 86_400_000;

    for (const reservation of activeReservations) {
      bookedRanges.push({
        checkIn: formatUtcDate(reservation.checkIn),
        checkOut: formatUtcDate(reservation.checkOut),
      });

      const resInTs = Date.UTC(
        reservation.checkIn.getUTCFullYear(),
        reservation.checkIn.getUTCMonth(),
        reservation.checkIn.getUTCDate()
      );
      const resOutTs = Date.UTC(
        reservation.checkOut.getUTCFullYear(),
        reservation.checkOut.getUTCMonth(),
        reservation.checkOut.getUTCDate()
      );

      const clampedStart = Math.max(resInTs, monthStartTs);
      const clampedEnd = Math.min(resOutTs, nextMonthStartTs);

      for (let ts = clampedStart; ts < clampedEnd; ts += MS_PER_DAY) {
        bookedDateSet.add(formatUtcDate(new Date(ts)));
      }
    }

    return {
      roomId: room.id,
      roomStatus: room.status,
      month: resolvedMonth,
      bookedDates: [...bookedDateSet].sort(),
      bookedRanges,
    };
  }
}
