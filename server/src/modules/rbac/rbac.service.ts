import type { PrismaClient } from "@prisma/client";
import { AppError } from "../../middlewares/error.middleware";
import { resolveUserPermissionCodes } from "../../middlewares/auth.middleware";
import { sendUserNotification } from "../../utils/notifications";
import { recordAuditLog } from "../../utils/security";

export class RbacService {
  constructor(private readonly prisma: PrismaClient) {}

  async listRolesAndPermissions() {
    const [roles, permissions] = await Promise.all([
      this.prisma.role.findMany({
        include: {
          parentRole: true,
          permissions: { include: { permission: true } },
        },
        orderBy: [{ id: "asc" }],
      }),
      this.prisma.permission.findMany({ orderBy: [{ module: "asc" }, { code: "asc" }] }),
    ]);

    return { roles, permissions };
  }

  async createRole(
    actorId: number,
    input: { code: string; name: string; description?: string; parentRoleId?: number | null }
  ) {
    const existing = await this.prisma.role.findUnique({ where: { code: input.code } });
    if (existing) throw new AppError(409, "Kode peran sudah ada");

    if (input.parentRoleId) {
      const parent = await this.prisma.role.findUnique({ where: { id: input.parentRoleId } });
      if (!parent) throw new AppError(404, "Peran induk tidak ditemukan");
    }

    const created = await this.prisma.role.create({
      data: {
        code: input.code,
        name: input.name,
        description: input.description ?? null,
        parentRoleId: input.parentRoleId ?? null,
      },
    });
    await recordAuditLog(this.prisma, {
      actorId,
      tableName: "roles",
      recordId: created.id,
      action: "INSERT",
      newData: created,
    });
    return created;
  }

  async createPermission(
    actorId: number,
    input: { code: string; module: string; action: string; description?: string }
  ) {
    const existing = await this.prisma.permission.findUnique({ where: { code: input.code } });
    if (existing) throw new AppError(409, "Kode izin sudah terdaftar");

    const created = await this.prisma.permission.create({
      data: {
        code: input.code,
        module: input.module,
        action: input.action,
        description: input.description ?? null,
      },
    });
    await recordAuditLog(this.prisma, {
      actorId,
      tableName: "permissions",
      recordId: created.id,
      action: "INSERT",
      newData: created,
    });
    return created;
  }

  async setRolePermissions(actorId: number, roleId: number, permissionIds: number[]) {
    const role = await this.prisma.role.findUnique({ where: { id: roleId } });
    if (!role) throw new AppError(404, "Peran tidak ditemukan");

    await this.prisma.$transaction(async (tx) => {
      await tx.rolePermission.deleteMany({ where: { roleId } });
      for (const pid of Array.from(new Set(permissionIds))) {
        await tx.rolePermission.create({ data: { roleId, permissionId: pid } });
      }
    });

    await recordAuditLog(this.prisma, {
      actorId,
      tableName: "role_permissions",
      recordId: roleId,
      action: "UPDATE",
      newData: { roleId, permissionIds },
    });
    return { roleId, permissionIds: Array.from(new Set(permissionIds)) };
  }

  async assignUserRole(
    actorId: number,
    input: { userId: number; roleId: number; expiresAt?: string | null; reason?: string }
  ) {
    const [user, role] = await Promise.all([
      this.prisma.user.findUnique({ where: { id: input.userId }, select: { id: true, name: true } }),
      this.prisma.role.findUnique({ where: { id: input.roleId } }),
    ]);
    if (!user) throw new AppError(404, "Pengguna tidak ditemukan");
    if (!role) throw new AppError(404, "Peran tidak ditemukan");

    const expiresAt = input.expiresAt ? new Date(input.expiresAt) : null;
    if (expiresAt && Number.isNaN(expiresAt.getTime())) {
      throw new AppError(400, "Tanggal berakhir akses tidak valid");
    }

    const assignment = await this.prisma.userRoleAssignment.create({
      data: {
        userId: input.userId,
        roleId: input.roleId,
        grantedById: actorId,
        expiresAt,
        reason: input.reason ?? null,
      },
    });

    await recordAuditLog(this.prisma, {
      actorId,
      tableName: "user_roles",
      recordId: assignment.id,
      action: "INSERT",
      newData: assignment,
    });
    await sendUserNotification(this.prisma, {
      userId: input.userId,
      category: "security",
      title: "Perubahan Hak Akses",
      message: `Peran ${role.name} diberikan kepada akun Anda${expiresAt ? ` hingga ${expiresAt.toISOString().slice(0, 10)}` : ""}.`,
    });
    return assignment;
  }

  async revokeUserRole(actorId: number, userId: number, roleId: number) {
    const result = await this.prisma.userRoleAssignment.deleteMany({
      where: { userId, roleId },
    });
    await recordAuditLog(this.prisma, {
      actorId,
      tableName: "user_roles",
      recordId: `${userId}:${roleId}`,
      action: "DELETE",
      oldData: { userId, roleId },
    });
    return { removedCount: result.count };
  }

  async getUserEffectivePermissions(userId: number) {
    const codes = await resolveUserPermissionCodes(this.prisma, userId);
    return { userId, permissions: Array.from(codes).sort() };
  }

  async requestAccessChange(
    requestedById: number,
    input: { targetUserId: number; roleCode: string; action: "grant" | "revoke"; reason: string }
  ) {
    const reqRow = await this.prisma.accessChangeRequest.create({
      data: {
        targetUserId: input.targetUserId,
        roleCode: input.roleCode,
        action: input.action,
        requestedById,
        status: "pending",
        reason: input.reason,
      },
    });
    await recordAuditLog(this.prisma, {
      actorId: requestedById,
      tableName: "access_change_requests",
      recordId: reqRow.id,
      action: "INSERT",
      newData: reqRow,
    });
    return reqRow;
  }

  async decideAccessChange(
    approverId: number,
    requestId: number,
    input: { decision: "approved" | "rejected"; decisionNote?: string }
  ) {
    const reqRow = await this.prisma.accessChangeRequest.findUnique({ where: { id: requestId } });
    if (!reqRow) throw new AppError(404, "Permintaan hak akses tidak ditemukan");
    if (reqRow.status !== "pending") throw new AppError(409, "Permintaan sudah diputuskan sebelumnya");
    if (reqRow.requestedById === approverId) {
      throw new AppError(403, "Pemohon tidak boleh menyetujui permintaannya sendiri (pemisahan tugas)");
    }

    const updated = await this.prisma.accessChangeRequest.update({
      where: { id: requestId },
      data: {
        status: input.decision,
        approvedById: approverId,
        decisionNote: input.decisionNote ?? null,
        decidedAt: new Date(),
      },
    });

    if (input.decision === "approved") {
      const role = await this.prisma.role.findUnique({ where: { code: reqRow.roleCode } });
      if (role) {
        if (reqRow.action === "grant") {
          await this.assignUserRole(approverId, {
            userId: reqRow.targetUserId,
            roleId: role.id,
            reason: reqRow.reason,
          });
        } else {
          await this.revokeUserRole(approverId, reqRow.targetUserId, role.id);
        }
      }
    }

    await recordAuditLog(this.prisma, {
      actorId: approverId,
      tableName: "access_change_requests",
      recordId: requestId,
      action: "UPDATE",
      oldData: { status: "pending" },
      newData: { status: input.decision, decisionNote: input.decisionNote },
    });
    return updated;
  }

  async setUserAccountStatus(
    actorId: number,
    targetUserId: number,
    input: { isActive: boolean; reason: string }
  ) {
    const user = await this.prisma.user.findUnique({
      where: { id: targetUserId },
      select: { id: true, isActive: true, email: true },
    });
    if (!user) throw new AppError(404, "Pengguna tidak ditemukan");
    if (targetUserId === actorId && !input.isActive) {
      throw new AppError(400, "Admin tidak dapat menonaktifkan akunnya sendiri");
    }

    const updated = await this.prisma.user.update({
      where: { id: targetUserId },
      data: {
        isActive: input.isActive,
        deactivatedReason: input.isActive ? null : input.reason,
        deactivatedAt: input.isActive ? null : new Date(),
      },
      select: { id: true, name: true, email: true, role: true, isActive: true, deactivatedReason: true },
    });

    if (!input.isActive) {
      await this.prisma.userSession.updateMany({
        where: { userId: targetUserId, revokedAt: null },
        data: { revokedAt: new Date() },
      });
    }

    await recordAuditLog(this.prisma, {
      actorId,
      tableName: "users",
      recordId: targetUserId,
      action: "UPDATE",
      oldData: { isActive: user.isActive },
      newData: { isActive: input.isActive, reason: input.reason },
    });

    return updated;
  }

  async getRbacMatrix() {
    const [roles, permissions, requests, users] = await Promise.all([
      this.prisma.role.findMany({
        include: { permissions: { include: { permission: true } } },
        orderBy: [{ id: "asc" }],
      }),
      this.prisma.permission.findMany({ orderBy: [{ code: "asc" }] }),
      this.prisma.accessChangeRequest.findMany({ orderBy: [{ createdAt: "desc" }], take: 20 }),
      this.prisma.user.findMany({
        select: { id: true, name: true, email: true, role: true, isActive: true, deactivatedReason: true },
        orderBy: [{ id: "asc" }],
      }),
    ]);

    const matrix = await Promise.all(
      roles.map(async (r) => {
        const permSet = new Set(r.permissions.map((rp) => rp.permission?.code).filter(Boolean));
        return {
          roleId: r.id,
          code: r.code,
          name: r.name,
          parentRoleId: r.parentRoleId,
          directPermissions: Array.from(permSet),
        };
      })
    );

    return { roles: matrix, permissions, requests, users };
  }
}
