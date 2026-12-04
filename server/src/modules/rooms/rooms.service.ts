import type {
  Prisma,
  PrismaClient,
  ReservationStatus,
  RoomStatus,
} from "@prisma/client";
import { AppError } from "../../middlewares/error.middleware";
import { diffDays, hasDateOverlap, parseUtcDate } from "../../utils/date";
import type { ListRoomsQuery } from "./rooms.schema";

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
}

export interface RoomAvailabilityDto {
  available: boolean;
  totalNights: number;
  pricePerNight: number;
  totalPrice: number;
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

  async listRooms(query: ListRoomsQuery): Promise<RoomListItemDto[]> {
    const where: Prisma.RoomWhereInput = {
      status: "active",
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

    return rooms.map((room) => {
      const { primaryImage, images } = mapImages(room.images);
      const facilities = mapFacilities(room.facilities);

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

    if (!room) {
      throw new AppError(404, "Kamar tidak ditemukan");
    }

    const { primaryImage, images } = mapImages(room.images);
    const facilities = mapFacilities(room.facilities);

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
    };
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
      },
    });

    if (!room) {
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
}
