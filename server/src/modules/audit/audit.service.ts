import type { PrismaClient } from "@prisma/client";
import { AppError } from "../../middlewares/error.middleware";
import { verifyAuditHashChain } from "../../utils/security";

export class AuditService {
  constructor(private readonly prisma: PrismaClient) {}

  async listAuditLogs(filter: {
    tableName?: string;
    actorId?: number;
    recordId?: string;
    from?: string;
    to?: string;
    limit?: number;
  }) {
    const rows = await this.prisma.auditLog.findMany({
      orderBy: [{ id: "desc" }],
      take: Math.min(filter.limit ?? 100, 200),
    });

    const fromMs = filter.from ? new Date(`${filter.from}T00:00:00.000Z`).getTime() : null;
    const toMs = filter.to ? new Date(`${filter.to}T23:59:59.999Z`).getTime() : null;

    return rows.filter((r) => {
      if (filter.tableName && r.tableName !== filter.tableName) return false;
      if (filter.actorId !== undefined && r.actorId !== filter.actorId) return false;
      if (filter.recordId && r.recordId !== filter.recordId) return false;
      const ts = r.createdAt.getTime();
      if (fromMs && ts < fromMs) return false;
      if (toMs && ts > toMs) return false;
      return true;
    });
  }

  async verifyHashChain() {
    return verifyAuditHashChain(this.prisma);
  }

  async listErrorLogs(limit = 50) {
    return this.prisma.errorLog.findMany({
      orderBy: [{ createdAt: "desc" }],
      take: Math.min(limit, 150),
    });
  }

  async listActivityLogs(userId?: number, limit = 80) {
    return this.prisma.activityLog.findMany({
      where: userId !== undefined ? { userId } : undefined,
      orderBy: [{ createdAt: "desc" }],
      take: Math.min(limit, 200),
    });
  }

  async detectSuspiciousActivity() {
    const [failedLogins, recentErrors] = await Promise.all([
      this.prisma.loginHistory.findMany({
        where: { success: false },
        orderBy: [{ createdAt: "desc" }],
        take: 200,
      }),
      this.prisma.errorLog.findMany({
        orderBy: [{ createdAt: "desc" }],
        take: 100,
      }),
    ]);

    const byEmail = new Map<string, number>();
    for (const fl of failedLogins) {
      byEmail.set(fl.email, (byEmail.get(fl.email) ?? 0) + 1);
    }

    const alerts: Array<{
      severity: "high" | "medium";
      type: string;
      subject: string;
      count: number;
      detail: string;
    }> = [];

    for (const [email, count] of byEmail.entries()) {
      if (count >= 3) {
        alerts.push({
          severity: count >= 5 ? "high" : "medium",
          type: "FAILED_LOGIN_SPIKE",
          subject: email,
          count,
          detail: `${count} percobaan login gagal tercatat pada akun ${email}.`,
        });
      }
    }

    const authErrors = recentErrors.filter((e) => e.statusCode === 401 || e.statusCode === 403);
    if (authErrors.length >= 5) {
      alerts.push({
        severity: "medium",
        type: "AUTHZ_PROBE_PATTERN",
        subject: "Middleware Keamanan",
        count: authErrors.length,
        detail: `Terdeteksi ${authErrors.length} penolakan akses 401/403 baru-baru ini.`,
      });
    }

    return {
      checkedAt: new Date().toISOString(),
      alertCount: alerts.length,
      alerts,
    };
  }

  async getDocumentTimeline(bookingCode: string) {
    const reservation = await this.prisma.reservation.findUnique({
      where: { bookingCode },
      include: {
        user: { select: { id: true, name: true, email: true } },
        room: { select: { id: true, roomNumber: true, name: true } },
        payments: true,
      },
    });

    if (!reservation) {
      throw new AppError(404, "Dokumen reservasi tidak ditemukan");
    }

    const [approvals, comments, audits] = await Promise.all([
      this.prisma.reservationApproval.findMany({
        where: { reservationId: reservation.id },
        orderBy: [{ createdAt: "asc" }],
      }),
      this.prisma.reservationComment.findMany({
        where: { reservationId: reservation.id },
        orderBy: [{ createdAt: "asc" }],
      }),
      this.prisma.auditLog.findMany({
        where: { tableName: "reservations", recordId: String(reservation.id) },
        orderBy: [{ createdAt: "asc" }],
      }),
    ]);

    const timeline: Array<{
      timestamp: string;
      category: string;
      title: string;
      detail: string;
    }> = [
      {
        timestamp: reservation.createdAt.toISOString(),
        category: "RESERVATION",
        title: `Reservasi ${reservation.bookingCode} dibuat`,
        detail: `${reservation.user?.name ?? "-"} memesan #${reservation.room?.roomNumber ?? "-"} (${reservation.status})`,
      },
    ];

    for (const p of reservation.payments ?? []) {
      timeline.push({
        timestamp: (p.paidAt ?? p.createdAt).toISOString(),
        category: "PAYMENT",
        title: `Pembayaran ${p.orderId} (${p.status})`,
        detail: `Nominal Rp ${Number(p.amount)} metode ${p.paymentMethod ?? "menunggu"}`,
      });
    }

    for (const a of approvals) {
      timeline.push({
        timestamp: (a.decidedAt ?? a.createdAt).toISOString(),
        category: "APPROVAL",
        title: `Persetujuan ${a.actionType} (${a.status})`,
        detail: a.reason,
      });
    }

    for (const c of comments) {
      timeline.push({
        timestamp: c.createdAt.toISOString(),
        category: "COMMENT",
        title: c.deletedAt ? "Komentar dihapus" : "Komentar staf",
        detail: c.deletedAt ? "[Dihapus dengan jejak audit]" : c.message,
      });
    }

    for (const au of audits) {
      timeline.push({
        timestamp: au.createdAt.toISOString(),
        category: "AUDIT",
        title: `Audit ${au.action} pada ${au.tableName}`,
        detail: `Hash: ${au.entryHash.slice(0, 16)}...`,
      });
    }

    timeline.sort((a, b) => a.timestamp.localeCompare(b.timestamp));

    return {
      bookingCode: reservation.bookingCode,
      status: reservation.status,
      timeline,
    };
  }
}
