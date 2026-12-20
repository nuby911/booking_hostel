import type { PrismaClient } from "@prisma/client";
import { AppError } from "../../middlewares/error.middleware";
import { sha256Hex } from "../../utils/security";

export interface HosteliaBackupSnapshot {
  version: string;
  exportedAt: string;
  checksumSha256: string;
  counts: Record<string, number>;
  tables: {
    facilities: unknown[];
    rooms: unknown[];
    roomFacilities: unknown[];
    promos: unknown[];
    hostelSettings: unknown[];
    hostelFaqs: unknown[];
  };
}

/**
 * Pure Node/Prisma snapshot exporter, checksum verifier, restore engine,
 * and audit-log Point-In-Time Recovery (PITR) simulator that works identically
 * locally, on Vercel serverless, and alongside native PostgreSQL `pg_dump`.
 */
export class BackupService {
  constructor(private readonly prisma: PrismaClient) {}

  async exportSnapshot(): Promise<HosteliaBackupSnapshot> {
    const [facilities, rooms, roomFacilities, promos, hostelSettings, hostelFaqs] =
      await Promise.all([
        this.prisma.facility.findMany({ orderBy: [{ id: "asc" }] }),
        this.prisma.room.findMany({ orderBy: [{ id: "asc" }] }),
        this.prisma.roomFacility.findMany({ orderBy: [{ id: "asc" }] }),
        this.prisma.promo.findMany({ orderBy: [{ id: "asc" }] }),
        this.prisma.hostelSetting.findMany({ orderBy: [{ id: "asc" }] }),
        this.prisma.hostelFaq.findMany({ orderBy: [{ id: "asc" }] }),
      ]);

    const tables = {
      facilities,
      rooms: rooms.map((r) => ({ ...r, pricePerNight: Number(r.pricePerNight) })),
      roomFacilities,
      promos: promos.map((p) => ({ ...p, discountValue: Number(p.discountValue) })),
      hostelSettings,
      hostelFaqs,
    };

    const payloadString = JSON.stringify(tables);
    const checksumSha256 = sha256Hex(payloadString);

    return {
      version: "hostelia-backup-v1",
      exportedAt: new Date().toISOString(),
      checksumSha256,
      counts: {
        facilities: facilities.length,
        rooms: rooms.length,
        roomFacilities: roomFacilities.length,
        promos: promos.length,
        hostelSettings: hostelSettings.length,
        hostelFaqs: hostelFaqs.length,
      },
      tables,
    };
  }

  async restoreFromSnapshot(
    snapshot: HosteliaBackupSnapshot,
    options?: { dryRun?: boolean }
  ) {
    if (!snapshot || snapshot.version !== "hostelia-backup-v1" || !snapshot.tables) {
      throw new AppError(400, "Format berkas backup HOSTELIA tidak valid");
    }

    const recomputed = sha256Hex(JSON.stringify(snapshot.tables));
    if (recomputed !== snapshot.checksumSha256) {
      throw new AppError(
        400,
        "Checksum SHA-256 snapshot tidak cocok (indikasi file rusak atau dimodifikasi)"
      );
    }

    if (options?.dryRun) {
      return {
        dryRun: true,
        verifiedChecksum: true,
        counts: snapshot.counts,
      };
    }

    const restoredCounts = {
      facilities: 0,
      rooms: 0,
      hostelSettings: 0,
    };

    await this.prisma.$transaction(async (tx) => {
      for (const f of snapshot.tables.facilities as Array<{
        id: number;
        name: string;
        icon: string;
        parentId?: number | null;
      }>) {
        const existingFac = await tx.facility.findUnique({ where: { name: f.name } });
        if (existingFac) {
          await tx.facility.update({
            where: { id: existingFac.id },
            data: { icon: f.icon, parentId: f.parentId ?? null },
          });
        } else {
          await tx.facility.create({
            data: { name: f.name, icon: f.icon, parentId: f.parentId ?? null },
          });
        }
        restoredCounts.facilities++;
      }

      for (const r of snapshot.tables.rooms as Array<{
        roomNumber: string;
        name: string;
        slug: string;
        description?: string | null;
        capacity: number;
        pricePerNight: number;
        status: "active" | "maintenance";
      }>) {
        const existingRoom = await tx.room.findUnique({
          where: { roomNumber: r.roomNumber },
        });
        if (existingRoom) {
          await tx.room.update({
            where: { id: existingRoom.id },
            data: {
              name: r.name,
              slug: r.slug,
              description: r.description ?? null,
              capacity: r.capacity,
              pricePerNight: r.pricePerNight,
              status: r.status,
            },
          });
        } else {
          await tx.room.create({
            data: {
              roomNumber: r.roomNumber,
              name: r.name,
              slug: r.slug,
              description: r.description ?? null,
              capacity: r.capacity,
              pricePerNight: r.pricePerNight,
              status: r.status,
            },
          });
        }
        restoredCounts.rooms++;
      }

      for (const s of snapshot.tables.hostelSettings as Array<{
        id: number;
        hostelName: string;
        address: string;
        phone: string;
        email: string;
        description?: string | null;
        checkinTime: string;
        checkoutTime: string;
        policies?: string | null;
      }>) {
        await tx.hostelSetting.upsert({
          where: { id: 1 },
          update: {
            hostelName: s.hostelName,
            address: s.address,
            phone: s.phone,
            email: s.email,
            description: s.description ?? null,
            checkinTime: s.checkinTime,
            checkoutTime: s.checkoutTime,
            policies: s.policies ?? null,
          },
          create: {
            id: 1,
            hostelName: s.hostelName,
            address: s.address,
            phone: s.phone,
            email: s.email,
            description: s.description ?? null,
            checkinTime: s.checkinTime,
            checkoutTime: s.checkoutTime,
            policies: s.policies ?? null,
          },
        });
        restoredCounts.hostelSettings++;
      }
    });

    return {
      dryRun: false,
      verifiedChecksum: true,
      restoredCounts,
    };
  }

  /**
   * Replays immutable `audit_logs` chronologically up to `targetTimestamp` for Point-In-Time Recovery inspection.
   */
  async previewPointInTime(targetTimestampIso: string, tableName?: string) {
    const cutoff = new Date(targetTimestampIso);
    if (Number.isNaN(cutoff.getTime())) {
      throw new AppError(400, "Format timestamp PITR tidak valid");
    }

    const events = await this.prisma.auditLog.findMany({
      where: tableName ? { tableName } : undefined,
      orderBy: [{ id: "asc" }],
    });

    const reconstructed = new Map<string, Record<string, unknown>>();
    let appliedCount = 0;

    for (const ev of events) {
      if (ev.createdAt.getTime() > cutoff.getTime()) break;
      appliedCount++;
      const entityKey = `${ev.tableName}:${ev.recordId}`;
      if (ev.action === "DELETE") {
        reconstructed.delete(entityKey);
      } else {
        const cur = reconstructed.get(entityKey) ?? {};
        const patch =
          ev.newData && typeof ev.newData === "object"
            ? (ev.newData as Record<string, unknown>)
            : {};
        reconstructed.set(entityKey, { ...cur, ...patch, _lastAuditId: ev.id });
      }
    }

    return {
      targetTimestamp: cutoff.toISOString(),
      replayedEvents: appliedCount,
      entitiesReconstructed: reconstructed.size,
      snapshot: Array.from(reconstructed.entries()).map(([entityKey, state]) => ({
        entityKey,
        state,
      })),
    };
  }
}
