import type { PrismaClient } from "@prisma/client";
import { createEmailGateway, type EmailGateway } from "../../config/email";
import { AppError } from "../../middlewares/error.middleware";
import { diffDays, formatUtcDate, parseUtcDate } from "../../utils/date";
import { enqueueEmail } from "./integrations.service";

const ALLOW_LISTED_FIELDS = {
  reservations: ["status", "roomId", "totalNights", "totalPrice", "guestCount", "createdAt"],
  payments: ["status", "provider", "paymentMethod", "amount", "paidAt"],
  rooms: ["status", "capacity", "pricePerNight", "roomNumber"],
} as const;

type QueryEntity = keyof typeof ALLOW_LISTED_FIELDS;

export class EnterpriseReportsService {
  constructor(
    private readonly prisma: PrismaClient,
    private readonly emailGateway: EmailGateway = createEmailGateway()
  ) {}

  private async summarizeRange(from: Date, toInclusive: Date) {
    const toExclusive = new Date(toInclusive.getTime() + 86_400_000);
    const totalDays = Math.max(1, diffDays(from, toExclusive));
    const [rooms, reservations, paidPayments] = await Promise.all([
      this.prisma.room.findMany({ where: { deletedAt: null } }),
      this.prisma.reservation.findMany({
        where: { checkIn: { lt: toExclusive }, checkOut: { gt: from } },
      }),
      this.prisma.payment.findMany({ where: { status: "paid" } }),
    ]);

    const activeRooms = rooms.filter((r) => r.status === "active").length;
    const paidInRange = paidPayments.filter((p) => {
      const ref = p.paidAt ?? p.createdAt;
      return ref.getTime() >= from.getTime() && ref.getTime() < toExclusive.getTime();
    });
    const revenue = paidInRange.reduce((s, p) => s + Number(p.amount), 0);
    let occupiedNights = 0;
    for (const r of reservations) {
      if (["confirmed", "checked_in", "completed"].includes(r.status)) {
        const s = Math.max(r.checkIn.getTime(), from.getTime());
        const e = Math.min(r.checkOut.getTime(), toExclusive.getTime());
        if (e > s) occupiedNights += Math.round((e - s) / 86_400_000);
      }
    }
    const cap = activeRooms * totalDays;
    return {
      from: formatUtcDate(from),
      to: formatUtcDate(toInclusive),
      revenue,
      paidTransactions: paidInRange.length,
      totalReservations: reservations.length,
      occupiedNights,
      occupancyRate: cap > 0 ? Math.min(100, Math.round((occupiedNights / cap) * 1000) / 10) : 0,
    };
  }

  /**
   * Compares two date periods (e.g., current month vs previous month) with growth deltas.
   */
  async comparePeriods(params: { fromA: string; toA: string; fromB: string; toB: string }) {
    const current = await this.summarizeRange(parseUtcDate(params.fromA), parseUtcDate(params.toA));
    const previous = await this.summarizeRange(parseUtcDate(params.fromB), parseUtcDate(params.toB));

    const pct = (cur: number, prev: number) => {
      if (prev === 0) return cur === 0 ? 0 : 100;
      return Math.round(((cur - prev) / prev) * 1000) / 10;
    };

    return {
      periodA: current,
      periodB: previous,
      deltas: {
        revenueDiff: current.revenue - previous.revenue,
        revenueGrowthPct: pct(current.revenue, previous.revenue),
        reservationsDiff: current.totalReservations - previous.totalReservations,
        reservationsGrowthPct: pct(current.totalReservations, previous.totalReservations),
        occupancyRateDiff: Math.round((current.occupancyRate - previous.occupancyRate) * 10) / 10,
      },
    };
  }

  /**
   * Cross-tabulation matrix: Room rows x Month columns (YYYY-01..YYYY-12) for revenue.
   */
  async getRoomMonthlyCrossTab(year: number) {
    const [rooms, reservations, paidPayments] = await Promise.all([
      this.prisma.room.findMany({ where: { deletedAt: null }, orderBy: [{ roomNumber: "asc" }] }),
      this.prisma.reservation.findMany({ select: { id: true, roomId: true } }),
      this.prisma.payment.findMany({ where: { status: "paid" } }),
    ]);

    const resvRoomMap = new Map(reservations.map((r) => [r.id, r.roomId]));
    const matrix = new Map<number, number[]>();
    for (const rm of rooms) {
      matrix.set(rm.id, new Array(12).fill(0));
    }

    for (const p of paidPayments) {
      const ref = p.paidAt ?? p.createdAt;
      if (ref.getUTCFullYear() !== year) continue;
      const roomId = resvRoomMap.get(p.reservationId);
      if (!roomId || !matrix.has(roomId)) continue;
      matrix.get(roomId)![ref.getUTCMonth()] += Number(p.amount);
    }

    const monthLabels = Array.from({ length: 12 }, (_, idx) => `${year}-${String(idx + 1).padStart(2, "0")}`);
    return {
      year,
      months: monthLabels,
      rows: rooms.map((rm) => {
        const monthly = matrix.get(rm.id) ?? new Array(12).fill(0);
        return {
          roomId: rm.id,
          roomNumber: rm.roomNumber,
          roomName: rm.name,
          monthly,
          yearTotal: monthly.reduce((a, b) => a + b, 0),
        };
      }),
    };
  }

  /**
   * Refreshes materialized `daily_revenue_summaries` and computes cumulative + rolling 7-day averages.
   */
  async refreshAndGetRevenueTrends(days = 14) {
    const paidPayments = await this.prisma.payment.findMany({
      where: { status: "paid" },
      orderBy: [{ paidAt: "asc" }],
    });
    const resvs = await this.prisma.reservation.findMany({
      select: { id: true, totalNights: true },
    });
    const resvNights = new Map(resvs.map((r) => [r.id, r.totalNights]));

    const byDate = new Map<string, { paidCount: number; totalRevenue: number; occupiedNights: number }>();
    for (const p of paidPayments) {
      const dateStr = formatUtcDate(p.paidAt ?? p.createdAt);
      const cur = byDate.get(dateStr) ?? { paidCount: 0, totalRevenue: 0, occupiedNights: 0 };
      cur.paidCount += 1;
      cur.totalRevenue += Number(p.amount);
      cur.occupiedNights += resvNights.get(p.reservationId) ?? 1;
      byDate.set(dateStr, cur);
    }

    for (const [dateStr, stats] of byDate.entries()) {
      const summaryDate = parseUtcDate(dateStr);
      await this.prisma.dailyRevenueSummary.upsert({
        where: { summaryDate },
        update: {
          paidCount: stats.paidCount,
          totalRevenue: stats.totalRevenue,
          occupiedNights: stats.occupiedNights,
        },
        create: {
          summaryDate,
          paidCount: stats.paidCount,
          totalRevenue: stats.totalRevenue,
          occupiedNights: stats.occupiedNights,
        },
      });
    }

    const stored = await this.prisma.dailyRevenueSummary.findMany({
      orderBy: [{ summaryDate: "asc" }],
    });
    const sliced = stored.slice(-Math.min(days, 90));

    let runningTotal = 0;
    return sliced.map((row, idx) => {
      const rev = Number(row.totalRevenue);
      runningTotal += rev;
      const winStart = Math.max(0, idx - 6);
      const windowSlice = sliced.slice(winStart, idx + 1);
      const movingAvg7d = Math.round(
        windowSlice.reduce((s, r) => s + Number(r.totalRevenue), 0) / windowSlice.length
      );
      return {
        date: formatUtcDate(row.summaryDate),
        paidCount: row.paidCount,
        totalRevenue: rev,
        occupiedNights: row.occupiedNights,
        cumulativeRevenue: runningTotal,
        movingAvg7d,
      };
    });
  }

  /**
   * Executes dynamic filter + sort strictly against allow-listed entity columns (zero arbitrary SQL injection).
   */
  async runDynamicQuery(input: {
    entity: QueryEntity;
    filters?: Array<{ field: string; op: "eq" | "gte" | "lte" | "contains"; value: string }>;
    sortBy?: string;
    sortDir?: "asc" | "desc";
    limit?: number;
  }) {
    const allowed = ALLOW_LISTED_FIELDS[input.entity] as readonly string[];
    if (!allowed) throw new AppError(400, "Entitas query tidak didukung");

    for (const f of input.filters ?? []) {
      if (!allowed.includes(f.field)) {
        throw new AppError(400, `Kolom filter '${f.field}' tidak diizinkan pada entitas ${input.entity}`);
      }
    }
    if (input.sortBy && !allowed.includes(input.sortBy)) {
      throw new AppError(400, `Kolom pengurutan '${input.sortBy}' tidak diizinkan`);
    }

    let rows: Array<Record<string, unknown>> = [];
    if (input.entity === "reservations") {
      rows = (await this.prisma.reservation.findMany()) as unknown as Array<Record<string, unknown>>;
    } else if (input.entity === "payments") {
      rows = (await this.prisma.payment.findMany()) as unknown as Array<Record<string, unknown>>;
    } else {
      rows = (await this.prisma.room.findMany({ where: { deletedAt: null } })) as unknown as Array<Record<string, unknown>>;
    }

    const filtered = rows.filter((row) =>
      (input.filters ?? []).every((f) => {
        const raw = row[f.field];
        if (raw === undefined || raw === null) return false;
        if (f.op === "eq") return String(raw).toLowerCase() === f.value.toLowerCase();
        if (f.op === "contains") return String(raw).toLowerCase().includes(f.value.toLowerCase());
        const numVal = raw instanceof Date ? raw.getTime() : Number(raw);
        const cmpVal = raw instanceof Date ? new Date(f.value).getTime() : Number(f.value);
        if (f.op === "gte") return numVal >= cmpVal;
        if (f.op === "lte") return numVal <= cmpVal;
        return true;
      })
    );

    if (input.sortBy) {
      const key = input.sortBy;
      const mult = input.sortDir === "asc" ? 1 : -1;
      filtered.sort((a, b) => {
        const va = a[key] instanceof Date ? (a[key] as Date).getTime() : Number(a[key]) || String(a[key]);
        const vb = b[key] instanceof Date ? (b[key] as Date).getTime() : Number(b[key]) || String(b[key]);
        return va > vb ? mult : va < vb ? -mult : 0;
      });
    }

    return {
      entity: input.entity,
      totalMatched: filtered.length,
      items: filtered.slice(0, Math.min(input.limit ?? 50, 200)),
    };
  }

  /**
   * Queues and dispatches a scheduled revenue report summary via email outbox.
   */
  async dispatchScheduledSummaryEmail(recipientEmail: string) {
    const trends = await this.refreshAndGetRevenueTrends(30);
    const totalRev = trends.reduce((s, t) => s + t.totalRevenue, 0);
    const totalPaid = trends.reduce((s, t) => s + t.paidCount, 0);
    const subject = `[HOSTELIA] Ringkasan Laporan Terjadwal (${new Date().toISOString().slice(0, 10)})`;
    const htmlBody = `<h3>Ringkasan Pendapatan 30 Hari Terakhir</h3><p>Transaksi Lunas: <b>${totalPaid}</b></p><p>Total Pendapatan: <b>Rp ${totalRev.toLocaleString("id-ID")}</b></p>`;

    await enqueueEmail(this.prisma, {
      recipient: recipientEmail,
      subject,
      htmlBody,
    });
    const sendRes = await this.emailGateway.sendEmail({
      to: recipientEmail,
      subject,
      html: htmlBody,
      text: `Transaksi Lunas: ${totalPaid}, Total Pendapatan: Rp ${totalRev}`,
    });
    return { recipient: recipientEmail, totalPaid, totalRevenue: totalRev, delivered: sendRes.delivered };
  }
}
