import type { PrismaClient } from "@prisma/client";
import { AppError } from "../../middlewares/error.middleware";
import { recordAuditLog } from "../../utils/security";

export interface PromoComputation {
  promoId: number;
  code: string;
  name: string;
  discountType: string;
  discountValue: number;
  discountAmount: number;
  finalTotal: number;
}

/**
 * Validates promo eligibility and computes final discounted amount server-side.
 * Caps discount so net payable stays >= Rp 1.000 for payment gateway compliance.
 */
export async function computePromoDiscount(
  prisma: Pick<PrismaClient, "promo">,
  code: string,
  nights: number,
  subtotal: number,
  now = new Date()
): Promise<PromoComputation> {
  const normalized = code.trim().toUpperCase();
  const promo = await prisma.promo.findUnique({ where: { code: normalized } });

  if (!promo || !promo.isActive) {
    throw new AppError(400, "Kode promo tidak valid atau sudah tidak aktif");
  }
  if (now.getTime() < promo.validFrom.getTime()) {
    throw new AppError(400, "Periode promo belum dimulai");
  }
  if (now.getTime() > promo.validUntil.getTime()) {
    throw new AppError(400, "Kode promo telah kedaluwarsa");
  }
  if (promo.usedCount >= promo.maxUses) {
    throw new AppError(409, "Kuota penggunaan kode promo sudah habis");
  }
  if (nights < promo.minNights) {
    throw new AppError(
      400,
      `Promo ${promo.code} membutuhkan minimal menginap ${promo.minNights} malam`
    );
  }

  const val = Number(promo.discountValue);
  const rawDiscount =
    promo.discountType === "percent"
      ? Math.round((subtotal * Math.min(val, 95)) / 100)
      : Math.round(val);
  const maxAllowed = Math.max(0, subtotal - 1000);
  const discountAmount = Math.max(0, Math.min(rawDiscount, maxAllowed));

  return {
    promoId: promo.id,
    code: promo.code,
    name: promo.name,
    discountType: promo.discountType,
    discountValue: val,
    discountAmount,
    finalTotal: Math.max(1000, subtotal - discountAmount),
  };
}

export class PromosService {
  constructor(private readonly prisma: PrismaClient) {}

  async listPromos(onlyActive = false) {
    const rows = await this.prisma.promo.findMany({
      where: onlyActive ? { isActive: true } : undefined,
      orderBy: [{ createdAt: "desc" }],
    });
    return rows.map((p) => ({
      id: p.id,
      code: p.code,
      name: p.name,
      discountType: p.discountType,
      discountValue: Number(p.discountValue),
      maxUses: p.maxUses,
      usedCount: p.usedCount,
      minNights: p.minNights,
      validFrom: p.validFrom.toISOString(),
      validUntil: p.validUntil.toISOString(),
      isActive: p.isActive,
    }));
  }

  async createPromo(
    actorId: number,
    input: {
      code: string;
      name: string;
      discountType: "percent" | "fixed";
      discountValue: number;
      maxUses: number;
      minNights: number;
      validFrom: string;
      validUntil: string;
      isActive?: boolean;
    }
  ) {
    const code = input.code.trim().toUpperCase();
    const clash = await this.prisma.promo.findUnique({ where: { code } });
    if (clash) throw new AppError(409, "Kode promo sudah terdaftar");

    const from = new Date(input.validFrom);
    const until = new Date(input.validUntil);
    if (until.getTime() <= from.getTime()) {
      throw new AppError(400, "Tanggal berakhir promo harus setelah tanggal mulai");
    }

    const created = await this.prisma.promo.create({
      data: {
        code,
        name: input.name,
        discountType: input.discountType,
        discountValue: input.discountValue,
        maxUses: input.maxUses,
        minNights: input.minNights,
        validFrom: from,
        validUntil: until,
        isActive: input.isActive ?? true,
      },
    });

    await recordAuditLog(this.prisma, {
      actorId,
      tableName: "promos",
      recordId: created.id,
      action: "INSERT",
      newData: { code: created.code, discountType: created.discountType, discountValue: Number(created.discountValue) },
    });

    return {
      ...created,
      discountValue: Number(created.discountValue),
      validFrom: created.validFrom.toISOString(),
      validUntil: created.validUntil.toISOString(),
    };
  }

  async togglePromo(actorId: number, id: number, isActive: boolean) {
    const existing = await this.prisma.promo.findUnique({ where: { id } });
    if (!existing) throw new AppError(404, "Promo tidak ditemukan");

    const updated = await this.prisma.promo.update({
      where: { id },
      data: { isActive },
    });
    await recordAuditLog(this.prisma, {
      actorId,
      tableName: "promos",
      recordId: id,
      action: "UPDATE",
      oldData: { isActive: existing.isActive },
      newData: { isActive },
    });
    return { id: updated.id, code: updated.code, isActive: updated.isActive };
  }
}
