import type {
  PaymentStatus,
  Prisma,
  PrismaClient,
  ReservationStatus,
  RoomStatus,
} from "@prisma/client";
import type { StorageGateway } from "../../config/supabase";
import type { UploadedImageFile } from "../../middlewares/upload.middleware";
import { AppError } from "../../middlewares/error.middleware";
import { diffDays, formatUtcDate, parseUtcDate } from "../../utils/date";
import { encryptSensitiveText, recordAuditLog } from "../../utils/security";
import { assertPeriodOpen } from "../enterprise/periods.service";
import type {
  AdminPaymentsQuery,
  AdminReportsQuery,
  AdminReservationsQuery,
  CheckinInput,
  CreateFaqInput,
  CreateFacilityInput,
  CreateRoomInput,
  UpdateFaqInput,
  UpdateFacilityInput,
  UpdateRoomInput,
  UpdateSettingsInput,
} from "./admin.schema";

const MONTH_LABELS_ID = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "Mei",
  "Jun",
  "Jul",
  "Agu",
  "Sep",
  "Okt",
  "Nov",
  "Des",
];

function slugify(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 110);
}

function sortImages<
  T extends { isPrimary: boolean; sortOrder: number; id: number },
>(images: T[]): T[] {
  return [...images].sort((a, b) => {
    if (a.isPrimary !== b.isPrimary) return a.isPrimary ? -1 : 1;
    if (a.sortOrder !== b.sortOrder) return a.sortOrder - b.sortOrder;
    return a.id - b.id;
  });
}

function getMonthKey(date: Date): string {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, "0");
  return `${y}-${m}`;
}

export class AdminService {
  constructor(
    private readonly prisma: PrismaClient,
    private readonly storage: StorageGateway
  ) {}

  private async expireOverduePending(now: Date): Promise<void> {
    const overdue = await this.prisma.reservation.findMany({
      where: {
        status: "pending_payment",
        expiresAt: { lte: now },
      },
      select: { id: true },
    });
    if (overdue.length === 0) return;

    const ids = overdue.map((r) => r.id);
    await this.prisma.reservation.updateMany({
      where: { id: { in: ids }, status: "pending_payment" },
      data: { status: "expired" },
    });
    await this.prisma.payment.updateMany({
      where: { reservationId: { in: ids }, status: "pending" },
      data: { status: "expired" },
    });
  }

  // ==================== DASHBOARD ====================
  async getDashboard() {
    const now = new Date();
    await this.expireOverduePending(now);

    const todayUtc = new Date(
      Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())
    );
    const tomorrowUtc = new Date(todayUtc.getTime() + 86_400_000);
    const currentMonthKey = getMonthKey(now);

    const [rooms, reservations, paidPayments] = await Promise.all([
      this.prisma.room.findMany(),
      this.prisma.reservation.findMany({
        include: {
          user: { select: { id: true, name: true, email: true } },
          room: { select: { id: true, roomNumber: true, name: true } },
        },
        orderBy: { createdAt: "desc" },
      }),
      this.prisma.payment.findMany({
        where: { status: "paid" },
      }),
    ]);

    const totalRooms = rooms.length;
    const activeRooms = rooms.filter((r) => r.status === "active").length;

    const occupiedRoomIds = new Set<number>();
    let activeReservations = 0;

    for (const r of reservations) {
      if (
        r.status === "checked_in" ||
        (r.status === "confirmed" &&
          r.checkIn.getTime() < tomorrowUtc.getTime() &&
          r.checkOut.getTime() > todayUtc.getTime())
      ) {
        occupiedRoomIds.add(r.roomId);
      }
      if (
        r.status === "confirmed" ||
        r.status === "checked_in" ||
        (r.status === "pending_payment" && r.expiresAt.getTime() > now.getTime())
      ) {
        activeReservations++;
      }
    }

    // Build 6-month revenue chart buckets (oldest -> newest)
    const buckets: Array<{
      month: string;
      label: string;
      revenue: number;
      bookings: number;
    }> = [];
    const bucketMap = new Map<
      string,
      { month: string; label: string; revenue: number; bookings: number }
    >();

    for (let offset = 5; offset >= 0; offset--) {
      const d = new Date(
        Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - offset, 1)
      );
      const key = getMonthKey(d);
      const item = {
        month: key,
        label: `${MONTH_LABELS_ID[d.getUTCMonth()]} ${String(
          d.getUTCFullYear()
        ).slice(-2)}`,
        revenue: 0,
        bookings: 0,
      };
      buckets.push(item);
      bucketMap.set(key, item);
    }

    let monthlyRevenue = 0;
    for (const p of paidPayments) {
      const refDate = p.paidAt ?? p.createdAt;
      const key = getMonthKey(refDate);
      const amt = Number(p.amount);
      if (key === currentMonthKey) {
        monthlyRevenue += amt;
      }
      const bucket = bucketMap.get(key);
      if (bucket) {
        bucket.revenue += amt;
        bucket.bookings += 1;
      }
    }

    const recentReservations = reservations.slice(0, 5).map((r) => ({
      id: r.id,
      bookingCode: r.bookingCode,
      guestName: r.user?.name ?? "-",
      roomName: r.room?.name ?? "-",
      roomNumber: r.room?.roomNumber ?? "-",
      checkIn: formatUtcDate(r.checkIn),
      checkOut: formatUtcDate(r.checkOut),
      totalNights: r.totalNights,
      totalPrice: Number(r.totalPrice),
      status: r.status as ReservationStatus,
      createdAt: r.createdAt.toISOString(),
    }));

    return {
      kpi: {
        totalRooms,
        activeRooms,
        occupiedToday: occupiedRoomIds.size,
        activeReservations,
        monthlyRevenue,
      },
      revenueChart: buckets,
      recentReservations,
    };
  }

  // ==================== ROOMS ====================
  private async getHydratedRoom(roomId: number) {
    const room = await this.prisma.room.findUnique({
      where: { id: roomId },
      include: {
        images: true,
        facilities: { include: { facility: true } },
      },
    });
    if (!room) {
      throw new AppError(404, "Kamar tidak ditemukan");
    }

    const reservationCount = await this.prisma.reservation.count({
      where: { roomId: room.id },
    });

    const images = sortImages(room.images).map((img) => ({
      id: img.id,
      imageUrl: img.imageUrl,
      storagePath: img.storagePath,
      isPrimary: img.isPrimary,
      sortOrder: img.sortOrder,
    }));

    const facilities = room.facilities
      .map((rf) => rf.facility)
      .filter((f): f is NonNullable<typeof f> => Boolean(f))
      .map((f) => ({ id: f.id, name: f.name, icon: f.icon }));

    return {
      id: room.id,
      roomNumber: room.roomNumber,
      name: room.name,
      slug: room.slug,
      description: room.description,
      capacity: room.capacity,
      pricePerNight: Number(room.pricePerNight),
      status: room.status as RoomStatus,
      primaryImage: images[0]?.imageUrl ?? null,
      images,
      facilities,
      reservationCount,
      createdAt: room.createdAt.toISOString(),
    };
  }

  async listRooms() {
    const [rooms, reservations] = await Promise.all([
      this.prisma.room.findMany({
        include: {
          images: true,
          facilities: { include: { facility: true } },
        },
        orderBy: { roomNumber: "asc" },
      }),
      this.prisma.reservation.findMany({
        select: { roomId: true },
      }),
    ]);

    const countMap = new Map<number, number>();
    for (const r of reservations) {
      countMap.set(r.roomId, (countMap.get(r.roomId) ?? 0) + 1);
    }

    return rooms.map((room) => {
      const images = sortImages(room.images).map((img) => ({
        id: img.id,
        imageUrl: img.imageUrl,
        storagePath: img.storagePath,
        isPrimary: img.isPrimary,
        sortOrder: img.sortOrder,
      }));
      const facilities = room.facilities
        .map((rf) => rf.facility)
        .filter((f): f is NonNullable<typeof f> => Boolean(f))
        .map((f) => ({ id: f.id, name: f.name, icon: f.icon }));

      return {
        id: room.id,
        roomNumber: room.roomNumber,
        name: room.name,
        slug: room.slug,
        description: room.description,
        capacity: room.capacity,
        pricePerNight: Number(room.pricePerNight),
        status: room.status as RoomStatus,
        deletedAt: room.deletedAt ? room.deletedAt.toISOString() : null,
        primaryImage: images[0]?.imageUrl ?? null,
        images,
        facilities,
        reservationCount: countMap.get(room.id) ?? 0,
        createdAt: room.createdAt.toISOString(),
      };
    });
  }

  async createRoom(input: CreateRoomInput) {
    const existingNumber = await this.prisma.room.findUnique({
      where: { roomNumber: input.roomNumber },
    });
    if (existingNumber) {
      throw new AppError(409, "Nomor kamar sudah digunakan");
    }

    const baseSlug = slugify(input.name) || `kamar-${slugify(input.roomNumber)}`;
    const existingSlug = await this.prisma.room.findUnique({
      where: { slug: baseSlug },
    });
    const slug = existingSlug
      ? `${baseSlug}-${slugify(input.roomNumber)}`
      : baseSlug;

    const uniqueFacilityIds = Array.from(new Set(input.facilityIds ?? []));

    const created = await this.prisma.$transaction(async (tx) => {
      const room = await tx.room.create({
        data: {
          roomNumber: input.roomNumber,
          name: input.name,
          slug,
          description: input.description ?? null,
          capacity: input.capacity,
          pricePerNight: input.pricePerNight,
          status: input.status,
        },
      });

      for (const facilityId of uniqueFacilityIds) {
        await tx.roomFacility.create({
          data: { roomId: room.id, facilityId },
        });
      }

      return room;
    }, { maxWait: 10_000, timeout: 20_000 });

    return this.getHydratedRoom(created.id);
  }

  async updateRoom(roomId: number, input: UpdateRoomInput, actorId?: number) {
    const existing = await this.prisma.room.findUnique({
      where: { id: roomId },
    });
    if (!existing) {
      throw new AppError(404, "Kamar tidak ditemukan");
    }

    const previousSnapshot = {
      roomNumber: existing.roomNumber,
      name: existing.name,
      slug: existing.slug,
      description: existing.description,
      capacity: existing.capacity,
      pricePerNight: Number(existing.pricePerNight),
      status: existing.status,
    };

    if (input.roomNumber && input.roomNumber !== existing.roomNumber) {
      const clash = await this.prisma.room.findUnique({
        where: { roomNumber: input.roomNumber },
      });
      if (clash && clash.id !== roomId) {
        throw new AppError(409, "Nomor kamar sudah digunakan");
      }
    }

    let nextSlug: string | undefined;
    if (input.name && input.name !== existing.name) {
      const baseSlug =
        slugify(input.name) ||
        `kamar-${slugify(input.roomNumber ?? existing.roomNumber)}`;
      const slugClash = await this.prisma.room.findUnique({
        where: { slug: baseSlug },
      });
      nextSlug =
        slugClash && slugClash.id !== roomId
          ? `${baseSlug}-${slugify(input.roomNumber ?? existing.roomNumber)}`
          : baseSlug;
    }

    await this.prisma.$transaction(async (tx) => {
      const updated = await tx.room.update({
        where: { id: roomId },
        data: {
          ...(input.roomNumber !== undefined
            ? { roomNumber: input.roomNumber }
            : {}),
          ...(input.name !== undefined ? { name: input.name } : {}),
          ...(nextSlug !== undefined ? { slug: nextSlug } : {}),
          ...(input.description !== undefined
            ? { description: input.description }
            : {}),
          ...(input.capacity !== undefined ? { capacity: input.capacity } : {}),
          ...(input.pricePerNight !== undefined
            ? { pricePerNight: input.pricePerNight }
            : {}),
          ...(input.status !== undefined ? { status: input.status } : {}),
        },
      });

      if (input.facilityIds !== undefined) {
        const uniqueIds = Array.from(new Set(input.facilityIds));
        await tx.roomFacility.deleteMany({ where: { roomId } });
        for (const facilityId of uniqueIds) {
          await tx.roomFacility.create({
            data: { roomId, facilityId },
          });
        }
      }

      if (tx.masterVersion?.create) {
        await tx.masterVersion.create({
          data: {
            entityType: "room",
            entityId: roomId,
            changedById: actorId ?? null,
            previousJson: previousSnapshot as unknown as Prisma.InputJsonValue,
            newJson: {
              roomNumber: updated.roomNumber,
              name: updated.name,
              slug: updated.slug,
              description: updated.description,
              capacity: updated.capacity,
              pricePerNight: Number(updated.pricePerNight),
              status: updated.status,
            } as unknown as Prisma.InputJsonValue,
            reason: "Pembaruan data kamar",
          },
        });
      }
    }, { maxWait: 10_000, timeout: 20_000 });

    await recordAuditLog(this.prisma, {
      actorId: actorId ?? null,
      tableName: "rooms",
      recordId: roomId,
      action: "UPDATE",
      oldData: previousSnapshot,
      newData: input,
    }).catch(() => {});

    return this.getHydratedRoom(roomId);
  }

  async softDeleteRoom(roomId: number, actorId?: number) {
    const existing = await this.prisma.room.findUnique({ where: { id: roomId } });
    if (!existing) throw new AppError(404, "Kamar tidak ditemukan");

    const activeCount = await this.prisma.reservation.count({
      where: {
        roomId,
        status: { in: ["pending_payment", "confirmed", "checked_in"] },
      },
    });
    if (activeCount > 0) {
      throw new AppError(409, "Kamar masih memiliki reservasi aktif");
    }

    const updated = await this.prisma.room.update({
      where: { id: roomId },
      data: { deletedAt: new Date(), status: "maintenance" },
    });
    await recordAuditLog(this.prisma, {
      actorId: actorId ?? null,
      tableName: "rooms",
      recordId: roomId,
      action: "DELETE",
      oldData: { deletedAt: existing.deletedAt, status: existing.status },
      newData: { deletedAt: updated.deletedAt?.toISOString() ?? null },
    }).catch(() => {});
    return { id: updated.id, deletedAt: updated.deletedAt?.toISOString() ?? null };
  }

  async restoreRoom(roomId: number, actorId?: number) {
    const existing = await this.prisma.room.findUnique({ where: { id: roomId } });
    if (!existing) throw new AppError(404, "Kamar tidak ditemukan");

    const updated = await this.prisma.room.update({
      where: { id: roomId },
      data: { deletedAt: null, status: "active" },
    });
    await recordAuditLog(this.prisma, {
      actorId: actorId ?? null,
      tableName: "rooms",
      recordId: roomId,
      action: "UPDATE",
      oldData: { deletedAt: existing.deletedAt },
      newData: { deletedAt: null, status: "active" },
    }).catch(() => {});
    return { id: updated.id, restored: true };
  }

  async listRoomVersions(roomId: number) {
    const rows = await this.prisma.masterVersion.findMany({
      where: { entityType: "room", entityId: roomId },
      orderBy: [{ createdAt: "desc" }],
    });
    return rows.map((v) => ({
      id: v.id,
      entityId: v.entityId,
      changedById: v.changedById,
      previousJson: v.previousJson,
      newJson: v.newJson,
      reason: v.reason,
      createdAt: v.createdAt.toISOString(),
    }));
  }

  async rollbackRoomVersion(roomId: number, versionId: number, actorId?: number) {
    const ver = await this.prisma.masterVersion.findUnique({ where: { id: versionId } });
    if (!ver || ver.entityType !== "room" || ver.entityId !== roomId) {
      throw new AppError(404, "Versi master kamar tidak ditemukan");
    }
    const prev = ver.previousJson as {
      roomNumber: string;
      name: string;
      description?: string | null;
      capacity: number;
      pricePerNight: number;
      status: RoomStatus;
    };
    return this.updateRoom(
      roomId,
      {
        roomNumber: prev.roomNumber,
        name: prev.name,
        description: prev.description ?? null,
        capacity: prev.capacity,
        pricePerNight: prev.pricePerNight,
        status: prev.status,
      },
      actorId
    );
  }

  async importRoomsFromCsv(csvContent: string, actorId?: number) {
    const lines = csvContent
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    if (lines.length < 2) {
      throw new AppError(400, "CSV minimal memiliki header dan 1 baris data kamar");
    }

    const header = lines[0].split(",").map((h) => h.trim().toLowerCase());
    const idx = {
      roomNumber: header.indexOf("roomnumber"),
      name: header.indexOf("name"),
      capacity: header.indexOf("capacity"),
      pricePerNight: header.indexOf("pricepernight"),
      status: header.indexOf("status"),
      description: header.indexOf("description"),
    };
    if (idx.roomNumber === -1 || idx.name === -1 || idx.capacity === -1 || idx.pricePerNight === -1) {
      throw new AppError(
        400,
        "Header CSV wajib mengandung kolom: roomNumber,name,capacity,pricePerNight"
      );
    }

    const rowErrors: string[] = [];
    const parsedRows: Array<{
      roomNumber: string;
      name: string;
      capacity: number;
      pricePerNight: number;
      status: RoomStatus;
      description: string | null;
    }> = [];
    const seenNumbers = new Set<string>();

    for (let i = 1; i < lines.length; i++) {
      const cols = lines[i].split(",").map((c) => c.trim());
      const roomNumber = cols[idx.roomNumber] ?? "";
      const name = cols[idx.name] ?? "";
      const capacity = Number(cols[idx.capacity]);
      const pricePerNight = Number(cols[idx.pricePerNight]);
      const rawStatus = idx.status !== -1 ? (cols[idx.status] || "active") : "active";
      const description = idx.description !== -1 ? (cols[idx.description] || null) : null;

      if (!roomNumber || !name) {
        rowErrors.push(`Baris ${i + 1}: roomNumber dan name wajib diisi`);
        continue;
      }
      if (seenNumbers.has(roomNumber)) {
        rowErrors.push(`Baris ${i + 1}: nomor kamar ${roomNumber} duplikat di CSV`);
        continue;
      }
      seenNumbers.add(roomNumber);

      if (!Number.isInteger(capacity) || capacity < 1 || capacity > 20) {
        rowErrors.push(`Baris ${i + 1}: kapasitas tidak valid (${cols[idx.capacity]})`);
        continue;
      }
      if (!Number.isFinite(pricePerNight) || pricePerNight <= 0) {
        rowErrors.push(`Baris ${i + 1}: harga tidak valid (${cols[idx.pricePerNight]})`);
        continue;
      }
      if (rawStatus !== "active" && rawStatus !== "maintenance") {
        rowErrors.push(`Baris ${i + 1}: status harus active atau maintenance`);
        continue;
      }

      parsedRows.push({
        roomNumber,
        name,
        capacity,
        pricePerNight,
        status: rawStatus,
        description,
      });
    }

    if (rowErrors.length > 0) {
      throw new AppError(
        400,
        "Validasi CSV gagal, seluruh impor dibatalkan (atomic rollback)",
        rowErrors.map((msg) => ({ field: "csvContent", message: msg }))
      );
    }

    const existingNums = await this.prisma.room.findMany({ select: { roomNumber: true } });
    const existingSet = new Set(existingNums.map((r) => r.roomNumber));
    const duplicates = parsedRows.filter((r) => existingSet.has(r.roomNumber));
    if (duplicates.length > 0) {
      throw new AppError(
        409,
        `Nomor kamar sudah terdaftar: ${duplicates.map((d) => d.roomNumber).join(", ")}`
      );
    }

    const createdIds = await this.prisma.$transaction(async (tx) => {
      const ids: number[] = [];
      for (const item of parsedRows) {
        const slug = `${slugify(item.name) || "kamar"}-${slugify(item.roomNumber)}`;
        const room = await tx.room.create({
          data: {
            roomNumber: item.roomNumber,
            name: item.name,
            slug,
            description: item.description,
            capacity: item.capacity,
            pricePerNight: item.pricePerNight,
            status: item.status,
          },
        });
        ids.push(room.id);
      }
      return ids;
    });

    await recordAuditLog(this.prisma, {
      actorId: actorId ?? null,
      tableName: "rooms",
      recordId: "bulk_csv",
      action: "INSERT",
      newData: { importedCount: createdIds.length, roomIds: createdIds },
    }).catch(() => {});

    return { importedCount: createdIds.length, roomIds: createdIds };
  }

  async deleteRoom(roomId: number) {
    const existing = await this.prisma.room.findUnique({
      where: { id: roomId },
      include: { images: true },
    });
    if (!existing) {
      throw new AppError(404, "Kamar tidak ditemukan");
    }

    const reservationCount = await this.prisma.reservation.count({
      where: { roomId },
    });
    if (reservationCount > 0) {
      throw new AppError(
        409,
        "Kamar memiliki riwayat reservasi. Ubah status ke Perbaikan."
      );
    }

    for (const img of existing.images) {
      if (img.storagePath) {
        await this.storage.deleteRoomImage(img.storagePath).catch(() => {});
      }
    }

    await this.prisma.room.delete({ where: { id: roomId } });
    return { id: roomId };
  }

  // ==================== ROOM IMAGES ====================
  async uploadRoomImage(
    roomId: number,
    file: UploadedImageFile,
    wantsPrimary: boolean
  ) {
    const room = await this.prisma.room.findUnique({
      where: { id: roomId },
      include: { images: true },
    });
    if (!room) {
      throw new AppError(404, "Kamar tidak ditemukan");
    }

    const totalSize = room.images.reduce((sum, img) => sum + ((img as { fileSize?: number }).fileSize ?? 0), 0);
    if (room.images.length >= 10 || totalSize + file.buffer.length > 25 * 1024 * 1024) {
      throw new AppError(400, "Kuota penyimpanan foto kamar tercapai (maks. 10 foto / 25 MB)");
    }

    const uploaded = await this.storage.uploadRoomImage({
      roomId,
      buffer: file.buffer,
      mimeType: file.mimeType,
    });

    const isPrimary = wantsPrimary || room.images.length === 0;
    const maxSort = room.images.reduce(
      (max, img) => Math.max(max, img.sortOrder),
      -1
    );
    const nextVersion = room.images.reduce(
      (max, img) => Math.max(max, (img as { version?: number }).version ?? 1),
      0
    ) + 1;

    const created = await this.prisma.$transaction(async (tx) => {
      if (isPrimary && room.images.length > 0) {
        await tx.roomImage.updateMany({
          where: { roomId },
          data: { isPrimary: false },
        });
      }
      return tx.roomImage.create({
        data: {
          roomId,
          imageUrl: uploaded.imageUrl,
          storagePath: uploaded.storagePath,
          isPrimary,
          sortOrder: maxSort + 1,
          version: nextVersion,
          fileSize: file.buffer.length,
        },
      });
    }, { maxWait: 10_000, timeout: 20_000 });

    return {
      id: created.id,
      roomId: created.roomId,
      imageUrl: created.imageUrl,
      storagePath: created.storagePath,
      isPrimary: created.isPrimary,
      sortOrder: created.sortOrder,
    };
  }

  async setPrimaryRoomImage(roomId: number, imageId: number) {
    const image = await this.prisma.roomImage.findUnique({
      where: { id: imageId },
    });
    if (!image || image.roomId !== roomId) {
      throw new AppError(404, "Foto kamar tidak ditemukan");
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.roomImage.updateMany({
        where: { roomId },
        data: { isPrimary: false },
      });
      await tx.roomImage.update({
        where: { id: imageId },
        data: { isPrimary: true },
      });
    }, { maxWait: 10_000, timeout: 20_000 });

    return this.getHydratedRoom(roomId);
  }

  async deleteRoomImage(roomId: number, imageId: number) {
    const image = await this.prisma.roomImage.findUnique({
      where: { id: imageId },
    });
    if (!image || image.roomId !== roomId) {
      throw new AppError(404, "Foto kamar tidak ditemukan");
    }

    if (image.storagePath) {
      await this.storage.deleteRoomImage(image.storagePath);
    }

    await this.prisma.roomImage.delete({ where: { id: imageId } });

    if (image.isPrimary) {
      const remaining = await this.prisma.roomImage.findMany({
        where: { roomId },
        orderBy: { sortOrder: "asc" },
      });
      if (remaining.length > 0) {
        await this.prisma.roomImage.update({
          where: { id: remaining[0].id },
          data: { isPrimary: true },
        });
      }
    }

    return { id: imageId };
  }

  // ==================== FACILITIES ====================
  async listFacilities() {
    const rows = await this.prisma.facility.findMany({
      orderBy: { name: "asc" },
    });
    return rows.map((f) => ({ id: f.id, name: f.name, icon: f.icon, parentId: f.parentId ?? null }));
  }

  async listFacilitiesTree() {
    const rows = await this.prisma.facility.findMany({ orderBy: { name: "asc" } });
    type FacilityNode = { id: number; name: string; icon: string; parentId: number | null; children: FacilityNode[] };
    const map = new Map<number, FacilityNode>();
    for (const f of rows) {
      map.set(f.id, { id: f.id, name: f.name, icon: f.icon, parentId: f.parentId ?? null, children: [] });
    }
    const roots: FacilityNode[] = [];
    for (const node of map.values()) {
      if (node.parentId && map.has(node.parentId)) {
        map.get(node.parentId)!.children.push(node);
      } else {
        roots.push(node);
      }
    }
    return roots;
  }

  async createFacility(input: CreateFacilityInput) {
    const existing = await this.prisma.facility.findUnique({
      where: { name: input.name },
    });
    if (existing) {
      throw new AppError(409, "Nama fasilitas sudah ada");
    }
    const created = await this.prisma.facility.create({
      data: { name: input.name, icon: input.icon, parentId: input.parentId ?? null },
    });
    return { id: created.id, name: created.name, icon: created.icon, parentId: created.parentId ?? null };
  }

  async updateFacility(id: number, input: UpdateFacilityInput) {
    const existing = await this.prisma.facility.findUnique({ where: { id } });
    if (!existing) {
      throw new AppError(404, "Fasilitas tidak ditemukan");
    }
    if (input.name && input.name !== existing.name) {
      const clash = await this.prisma.facility.findUnique({
        where: { name: input.name },
      });
      if (clash && clash.id !== id) {
        throw new AppError(409, "Nama fasilitas sudah ada");
      }
    }
    const updated = await this.prisma.facility.update({
      where: { id },
      data: {
        ...(input.name !== undefined ? { name: input.name } : {}),
        ...(input.icon !== undefined ? { icon: input.icon } : {}),
        ...(input.parentId !== undefined ? { parentId: input.parentId } : {}),
      },
    });
    return { id: updated.id, name: updated.name, icon: updated.icon, parentId: updated.parentId ?? null };
  }

  async deleteFacility(id: number) {
    const existing = await this.prisma.facility.findUnique({ where: { id } });
    if (!existing) {
      throw new AppError(404, "Fasilitas tidak ditemukan");
    }
    await this.prisma.facility.delete({ where: { id } });
    return { id };
  }

  // ==================== RESERVATIONS ====================
  async listReservations(query: AdminReservationsQuery) {
    const now = new Date();
    await this.expireOverduePending(now);

    const rows = await this.prisma.reservation.findMany({
      where: {
        ...(query.status ? { status: query.status } : {}),
      },
      include: {
        user: { select: { id: true, name: true, email: true, phone: true } },
        room: { select: { id: true, roomNumber: true, name: true } },
        payments: true,
      },
      orderBy: { createdAt: "desc" },
    });

    const searchLower = query.search?.toLowerCase();
    const fromDate = query.from ? parseUtcDate(query.from) : null;
    const toDate = query.to ? parseUtcDate(query.to) : null;

    const filtered = rows.filter((r) => {
      if (fromDate && r.checkIn.getTime() < fromDate.getTime()) return false;
      if (toDate && r.checkIn.getTime() > toDate.getTime()) return false;
      if (searchLower) {
        const hay = [
          r.bookingCode,
          r.user?.name ?? "",
          r.user?.email ?? "",
          r.room?.name ?? "",
          r.room?.roomNumber ?? "",
        ]
          .join(" ")
          .toLowerCase();
        if (!hay.includes(searchLower)) return false;
      }
      return true;
    });

    return filtered.map((r) => {
      const sortedPayments = [...r.payments].sort(
        (a, b) => b.createdAt.getTime() - a.createdAt.getTime() || b.id - a.id
      );
      const latest = sortedPayments[0];
      return {
        id: r.id,
        bookingCode: r.bookingCode,
        checkIn: formatUtcDate(r.checkIn),
        checkOut: formatUtcDate(r.checkOut),
        guestCount: r.guestCount,
        totalNights: r.totalNights,
        roomPrice: Number(r.roomPrice),
        totalPrice: Number(r.totalPrice),
        status: r.status as ReservationStatus,
        identityNumber: r.identityNumber,
        notes: r.notes,
        expiresAt: r.expiresAt.toISOString(),
        checkedInAt: r.checkedInAt ? r.checkedInAt.toISOString() : null,
        checkedOutAt: r.checkedOutAt ? r.checkedOutAt.toISOString() : null,
        createdAt: r.createdAt.toISOString(),
        user: {
          id: r.user.id,
          name: r.user.name,
          email: r.user.email,
          phone: r.user.phone,
        },
        room: {
          id: r.room.id,
          roomNumber: r.room.roomNumber,
          name: r.room.name,
        },
        paymentStatus: (latest?.status ?? null) as PaymentStatus | null,
        orderId: latest?.orderId ?? null,
      };
    });
  }

  async checkinReservation(id: number, input: CheckinInput, actorId?: number) {
    const existing = await this.prisma.reservation.findUnique({
      where: { id },
    });
    if (!existing) {
      throw new AppError(404, "Reservasi tidak ditemukan");
    }
    if (existing.status !== "confirmed") {
      throw new AppError(
        400,
        "Check-in hanya dapat dilakukan untuk reservasi berstatus Lunas"
      );
    }

    await assertPeriodOpen(this.prisma, existing.checkIn);

    if (this.prisma.reservationApproval?.findFirst) {
      const pendingApproval = await this.prisma.reservationApproval.findFirst({
        where: { reservationId: id, status: "pending" },
      });
      if (pendingApproval) {
        throw new AppError(
          409,
          "Reservasi masih menunggu persetujuan supervisor sebelum check-in"
        );
      }
    }

    const updated = await this.prisma.reservation.update({
      where: { id },
      data: {
        status: "checked_in",
        identityNumber: input.identityNumber,
        identityEncrypted: encryptSensitiveText(input.identityNumber),
        checkedInAt: new Date(),
      },
    });

    await recordAuditLog(this.prisma, {
      actorId: actorId ?? null,
      tableName: "reservations",
      recordId: id,
      action: "UPDATE",
      oldData: { status: existing.status },
      newData: { status: "checked_in" },
    }).catch(() => {});

    return {
      id: updated.id,
      bookingCode: updated.bookingCode,
      status: updated.status,
      identityNumber: updated.identityNumber,
      checkedInAt: updated.checkedInAt?.toISOString() ?? null,
    };
  }

  async checkoutReservation(id: number, actorId?: number) {
    const existing = await this.prisma.reservation.findUnique({
      where: { id },
    });
    if (!existing) {
      throw new AppError(404, "Reservasi tidak ditemukan");
    }
    if (existing.status !== "checked_in") {
      throw new AppError(
        400,
        "Check-out hanya dapat dilakukan untuk tamu yang sedang menginap"
      );
    }

    await assertPeriodOpen(this.prisma, existing.checkIn);

    const updated = await this.prisma.reservation.update({
      where: { id },
      data: {
        status: "completed",
        checkedOutAt: new Date(),
      },
    });

    await recordAuditLog(this.prisma, {
      actorId: actorId ?? null,
      tableName: "reservations",
      recordId: id,
      action: "UPDATE",
      oldData: { status: existing.status },
      newData: { status: "completed" },
    }).catch(() => {});

    return {
      id: updated.id,
      bookingCode: updated.bookingCode,
      status: updated.status,
      checkedOutAt: updated.checkedOutAt?.toISOString() ?? null,
    };
  }

  // ==================== PAYMENTS ====================
  async listPayments(query: AdminPaymentsQuery) {
    const [payments, reservations] = await Promise.all([
      this.prisma.payment.findMany({
        where: {
          ...(query.status ? { status: query.status } : {}),
        },
        orderBy: { createdAt: "desc" },
      }),
      this.prisma.reservation.findMany({
        include: {
          user: { select: { name: true, email: true } },
          room: { select: { name: true, roomNumber: true } },
        },
      }),
    ]);

    const resvMap = new Map(reservations.map((r) => [r.id, r]));
    const searchLower = query.search?.toLowerCase();

    const mapped = payments.map((p) => {
      const resv = resvMap.get(p.reservationId);
      return {
        id: p.id,
        orderId: p.orderId,
        transactionId: p.transactionId,
        provider: p.provider,
        amount: Number(p.amount),
        paymentMethod: p.paymentMethod,
        status: p.status as PaymentStatus,
        paidAt: p.paidAt ? p.paidAt.toISOString() : null,
        expiredAt: p.expiredAt ? p.expiredAt.toISOString() : null,
        createdAt: p.createdAt.toISOString(),
        bookingCode: resv?.bookingCode ?? "-",
        guestName: resv?.user?.name ?? "-",
        roomName: resv?.room?.name ?? "-",
        roomNumber: resv?.room?.roomNumber ?? "-",
      };
    });

    if (!searchLower) return mapped;

    return mapped.filter((item) =>
      [item.orderId, item.bookingCode, item.guestName, item.transactionId ?? ""]
        .join(" ")
        .toLowerCase()
        .includes(searchLower)
    );
  }

  // ==================== FAQS ====================
  async listFaqs() {
    const rows = await this.prisma.hostelFaq.findMany({
      orderBy: [{ sortOrder: "asc" }, { id: "asc" }],
    });
    return rows.map((f) => ({
      id: f.id,
      category: f.category,
      question: f.question,
      answer: f.answer,
      isActive: f.isActive,
      sortOrder: f.sortOrder,
    }));
  }

  async createFaq(input: CreateFaqInput) {
    const created = await this.prisma.hostelFaq.create({
      data: {
        category: input.category,
        question: input.question,
        answer: input.answer,
        isActive: input.isActive,
        sortOrder: input.sortOrder,
      },
    });
    return {
      id: created.id,
      category: created.category,
      question: created.question,
      answer: created.answer,
      isActive: created.isActive,
      sortOrder: created.sortOrder,
    };
  }

  async updateFaq(id: number, input: UpdateFaqInput) {
    const existing = await this.prisma.hostelFaq.findUnique({ where: { id } });
    if (!existing) {
      throw new AppError(404, "FAQ tidak ditemukan");
    }
    const updated = await this.prisma.hostelFaq.update({
      where: { id },
      data: {
        ...(input.category !== undefined ? { category: input.category } : {}),
        ...(input.question !== undefined ? { question: input.question } : {}),
        ...(input.answer !== undefined ? { answer: input.answer } : {}),
        ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
        ...(input.sortOrder !== undefined ? { sortOrder: input.sortOrder } : {}),
      },
    });
    return {
      id: updated.id,
      category: updated.category,
      question: updated.question,
      answer: updated.answer,
      isActive: updated.isActive,
      sortOrder: updated.sortOrder,
    };
  }

  async deleteFaq(id: number) {
    const existing = await this.prisma.hostelFaq.findUnique({ where: { id } });
    if (!existing) {
      throw new AppError(404, "FAQ tidak ditemukan");
    }
    await this.prisma.hostelFaq.delete({ where: { id } });
    return { id };
  }

  // ==================== SETTINGS ====================
  async getSettings() {
    const row = await this.prisma.hostelSetting.findUnique({
      where: { id: 1 },
    });
    return row
      ? {
          id: row.id,
          hostelName: row.hostelName,
          address: row.address,
          phone: row.phone,
          email: row.email,
          description: row.description,
          checkinTime: row.checkinTime,
          checkoutTime: row.checkoutTime,
          policies: row.policies,
        }
      : null;
  }

  async updateSettings(input: UpdateSettingsInput) {
    const saved = await this.prisma.hostelSetting.upsert({
      where: { id: 1 },
      update: {
        hostelName: input.hostelName,
        address: input.address,
        phone: input.phone,
        email: input.email,
        description: input.description ?? null,
        checkinTime: input.checkinTime,
        checkoutTime: input.checkoutTime,
        policies: input.policies ?? null,
      },
      create: {
        id: 1,
        hostelName: input.hostelName,
        address: input.address,
        phone: input.phone,
        email: input.email,
        description: input.description ?? null,
        checkinTime: input.checkinTime,
        checkoutTime: input.checkoutTime,
        policies: input.policies ?? null,
      },
    });

    return {
      id: saved.id,
      hostelName: saved.hostelName,
      address: saved.address,
      phone: saved.phone,
      email: saved.email,
      description: saved.description,
      checkinTime: saved.checkinTime,
      checkoutTime: saved.checkoutTime,
      policies: saved.policies,
    };
  }

  // ==================== REPORTS ====================
  async getReports(query: AdminReportsQuery) {
    const now = new Date();
    const defaultFrom = new Date(
      Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1)
    );
    const defaultTo = new Date(
      Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())
    );

    const fromDate = query.from ? parseUtcDate(query.from) : defaultFrom;
    const toDate = query.to ? parseUtcDate(query.to) : defaultTo;
    const toExclusive = new Date(toDate.getTime() + 86_400_000);
    const totalDays = Math.max(1, diffDays(fromDate, toExclusive));

    const [rooms, reservations, paidPayments] = await Promise.all([
      this.prisma.room.findMany(),
      this.prisma.reservation.findMany({
        include: {
          user: { select: { name: true, email: true } },
          room: { select: { name: true, roomNumber: true } },
        },
        orderBy: { createdAt: "desc" },
      }),
      this.prisma.payment.findMany({
        where: { status: "paid" },
        orderBy: { paidAt: "desc" },
      }),
    ]);

    const resvMap = new Map(reservations.map((r) => [r.id, r]));
    const activeRoomsCount = rooms.filter((r) => r.status === "active").length;

    const rangeReservations = reservations.filter(
      (r) =>
        r.checkIn.getTime() < toExclusive.getTime() &&
        r.checkOut.getTime() > fromDate.getTime()
    );

    let occupiedRoomNights = 0;
    let completedReservations = 0;
    let cancelledReservations = 0;

    for (const r of rangeReservations) {
      if (r.status === "completed") completedReservations++;
      if (r.status === "cancelled" || r.status === "expired") {
        cancelledReservations++;
      }
      if (
        r.status === "confirmed" ||
        r.status === "checked_in" ||
        r.status === "completed"
      ) {
        const overlapStart = Math.max(r.checkIn.getTime(), fromDate.getTime());
        const overlapEnd = Math.min(r.checkOut.getTime(), toExclusive.getTime());
        if (overlapEnd > overlapStart) {
          occupiedRoomNights += Math.round(
            (overlapEnd - overlapStart) / 86_400_000
          );
        }
      }
    }

    const totalCapacityNights = activeRoomsCount * totalDays;
    const occupancyRate =
      totalCapacityNights > 0
        ? Math.min(
            100,
            Math.round((occupiedRoomNights / totalCapacityNights) * 1000) / 10
          )
        : 0;

    const transactions = paidPayments
      .filter((p) => {
        const ref = p.paidAt ?? p.createdAt;
        return (
          ref.getTime() >= fromDate.getTime() &&
          ref.getTime() < toExclusive.getTime()
        );
      })
      .map((p) => {
        const resv = resvMap.get(p.reservationId);
        return {
          orderId: p.orderId,
          bookingCode: resv?.bookingCode ?? "-",
          guestName: resv?.user?.name ?? "-",
          roomName: resv?.room?.name ?? "-",
          roomNumber: resv?.room?.roomNumber ?? "-",
          checkIn: resv ? formatUtcDate(resv.checkIn) : "-",
          checkOut: resv ? formatUtcDate(resv.checkOut) : "-",
          totalNights: resv?.totalNights ?? 0,
          paymentMethod: p.paymentMethod,
          amount: Number(p.amount),
          paidAt: (p.paidAt ?? p.createdAt).toISOString(),
        };
      });

    const totalRevenue = transactions.reduce((sum, t) => sum + t.amount, 0);

    return {
      summary: {
        from: formatUtcDate(fromDate),
        to: formatUtcDate(toDate),
        totalRevenue,
        paidTransactions: transactions.length,
        totalReservations: rangeReservations.length,
        completedReservations,
        cancelledReservations,
        occupiedRoomNights,
        occupancyRate,
      },
      transactions,
    };
  }

  // ==================== REVIEWS MODERATION ====================
  async listReviews() {
    const rows = await this.prisma.review.findMany({
      include: {
        user: { select: { id: true, name: true, email: true } },
        room: { select: { id: true, roomNumber: true, name: true } },
        reservation: { select: { id: true, bookingCode: true } },
      },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    });

    return rows.map((r) => ({
      id: r.id,
      rating: r.rating,
      comment: r.comment,
      isVisible: r.isVisible,
      createdAt: r.createdAt.toISOString(),
      guest: {
        id: r.user?.id ?? r.userId,
        name: r.user?.name ?? "-",
        email: r.user?.email ?? "-",
      },
      room: {
        id: r.room?.id ?? r.roomId,
        roomNumber: r.room?.roomNumber ?? "-",
        name: r.room?.name ?? "-",
      },
      bookingCode: r.reservation?.bookingCode ?? "-",
    }));
  }

  async toggleReviewVisibility(id: number, isVisible: boolean) {
    const existing = await this.prisma.review.findUnique({
      where: { id },
      select: { id: true },
    });
    if (!existing) {
      throw new AppError(404, "Ulasan tidak ditemukan");
    }

    const updated = await this.prisma.review.update({
      where: { id },
      data: { isVisible },
    });

    return {
      id: updated.id,
      isVisible: updated.isVisible,
    };
  }

  async deleteReview(id: number) {
    const existing = await this.prisma.review.findUnique({
      where: { id },
      select: { id: true },
    });
    if (!existing) {
      throw new AppError(404, "Ulasan tidak ditemukan");
    }

    await this.prisma.review.delete({ where: { id } });
    return { id };
  }
}
