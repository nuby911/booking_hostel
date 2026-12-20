import type { PrismaClient } from "@prisma/client";
import { AppError } from "../../middlewares/error.middleware";
import { recordAuditLog } from "../../utils/security";

export function toPeriodMonth(date: Date): string {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, "0");
  return `${y}-${m}`;
}

/**
 * Ensures financial/booking mutations do not modify a closed accounting month.
 */
export async function assertPeriodOpen(
  prisma: PrismaClient,
  targetDate: Date
): Promise<void> {
  if (!prisma?.closedPeriod?.findUnique) return;
  const periodMonth = toPeriodMonth(targetDate);
  const existing = await prisma.closedPeriod.findUnique({
    where: { periodMonth },
  });
  if (existing?.isLocked) {
    throw new AppError(
      423,
      `Periode ${periodMonth} telah ditutup (tutup buku). Buka kembali periode dengan otorisasi admin.`
    );
  }
}

export class ClosedPeriodsService {
  constructor(private readonly prisma: PrismaClient) {}

  async listPeriods() {
    const rows = await this.prisma.closedPeriod.findMany({
      orderBy: [{ periodMonth: "desc" }],
    });
    return rows.map((p) => ({
      id: p.id,
      periodMonth: p.periodMonth,
      isLocked: p.isLocked,
      closedById: p.closedById,
      closedAt: p.closedAt.toISOString(),
      reopenedById: p.reopenedById,
      reopenedAt: p.reopenedAt ? p.reopenedAt.toISOString() : null,
      reopenReason: p.reopenReason,
    }));
  }

  async closePeriod(actorId: number, periodMonth: string) {
    const existing = await this.prisma.closedPeriod.findUnique({
      where: { periodMonth },
    });
    if (existing?.isLocked) {
      throw new AppError(409, `Periode ${periodMonth} sudah berstatus ditutup`);
    }

    const saved = existing
      ? await this.prisma.closedPeriod.update({
          where: { periodMonth },
          data: {
            isLocked: true,
            closedById: actorId,
            closedAt: new Date(),
          },
        })
      : await this.prisma.closedPeriod.create({
          data: {
            periodMonth,
            isLocked: true,
            closedById: actorId,
            closedAt: new Date(),
          },
        });

    await recordAuditLog(this.prisma, {
      actorId,
      tableName: "closed_periods",
      recordId: saved.id,
      action: "ACTION",
      newData: { periodMonth, isLocked: true },
    });

    return {
      id: saved.id,
      periodMonth: saved.periodMonth,
      isLocked: saved.isLocked,
      closedAt: saved.closedAt.toISOString(),
    };
  }

  async reopenPeriod(actorId: number, periodMonth: string, reason: string) {
    const existing = await this.prisma.closedPeriod.findUnique({
      where: { periodMonth },
    });
    if (!existing) {
      throw new AppError(404, `Periode ${periodMonth} tidak ditemukan`);
    }
    if (!existing.isLocked) {
      throw new AppError(400, `Periode ${periodMonth} sudah dalam keadaan terbuka`);
    }

    const updated = await this.prisma.closedPeriod.update({
      where: { periodMonth },
      data: {
        isLocked: false,
        reopenedById: actorId,
        reopenedAt: new Date(),
        reopenReason: reason,
      },
    });

    await recordAuditLog(this.prisma, {
      actorId,
      tableName: "closed_periods",
      recordId: updated.id,
      action: "UPDATE",
      oldData: { isLocked: true },
      newData: { isLocked: false, reason },
    });

    return {
      id: updated.id,
      periodMonth: updated.periodMonth,
      isLocked: updated.isLocked,
      reopenedAt: updated.reopenedAt?.toISOString() ?? null,
      reopenReason: updated.reopenReason,
    };
  }
}
