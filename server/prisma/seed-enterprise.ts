import type { PrismaClient } from "@prisma/client";

const DEFAULT_ROLES = [
  { code: "super_admin", name: "Super Admin", description: "Akses penuh seluruh modul sistem dan tata kelola keamanan", parentCode: null },
  { code: "admin", name: "Admin Operasional", description: "Pengelolaan kamar, reservasi, pembayaran, dan laporan", parentCode: "super_admin" },
  { code: "staff_resepsionis", name: "Staf Resepsionis", description: "Operasional check-in, check-out, dan layanan tamu", parentCode: "admin" },
  { code: "guest", name: "Tamu Terdaftar", description: "Pemesanan kamar privat, ulasan, dan pengelolaan profil", parentCode: null },
] as const;

const DEFAULT_PERMISSIONS = [
  { code: "rooms:read", module: "rooms", action: "read", description: "Membaca katalog kamar" },
  { code: "rooms:write", module: "rooms", action: "write", description: "Mengubah data dan harga kamar" },
  { code: "reservations:manage", module: "reservations", action: "manage", description: "Mengelola reservasi, check-in, dan check-out" },
  { code: "reports:view", module: "reports", action: "view", description: "Mengakses laporan pendapatan dan analitik" },
  { code: "audit:read", module: "audit", action: "read", description: "Membaca log audit dan verifikasi hash chain" },
  { code: "rbac:manage", module: "rbac", action: "manage", description: "Mengelola peran, izin, dan maker-checker" },
  { code: "system:backup", module: "system", action: "backup", description: "Ekspor backup snapshot dan simulasi PITR" },
] as const;

const ROLE_PERMISSION_MAP: Record<string, string[]> = {
  super_admin: [
    "rooms:read",
    "rooms:write",
    "reservations:manage",
    "reports:view",
    "audit:read",
    "rbac:manage",
    "system:backup",
  ],
  admin: ["rooms:read", "rooms:write", "reservations:manage", "reports:view", "audit:read"],
  staff_resepsionis: ["rooms:read", "reservations:manage"],
  guest: ["rooms:read"],
};

const DEFAULT_PROMOS = [
  {
    code: "HOSTELIA10",
    name: "Diskon 10% Pemesanan Online",
    discountType: "percent",
    discountValue: 10,
    maxUses: 500,
    minNights: 1,
    validFrom: new Date("2026-01-01T00:00:00.000Z"),
    validUntil: new Date("2027-12-31T23:59:59.000Z"),
    isActive: true,
  },
  {
    code: "WEEKEND50K",
    name: "Potongan Rp 50.000 Minimal 2 Malam",
    discountType: "fixed",
    discountValue: 50000,
    maxUses: 200,
    minNights: 2,
    validFrom: new Date("2026-01-01T00:00:00.000Z"),
    validUntil: new Date("2027-12-31T23:59:59.000Z"),
    isActive: true,
  },
] as const;

/**
 * Idempotently seeds enterprise default records (RBAC roles, permissions, role bindings,
 * admin assignment, and starter promos) without touching core `runSeed` return shape.
 */
export async function seedEnterpriseDefaults(prisma: PrismaClient) {
  const roleIdByCode = new Map<string, number>();

  for (const r of DEFAULT_ROLES) {
    const parentRoleId = r.parentCode ? (roleIdByCode.get(r.parentCode) ?? null) : null;
    const existing = await prisma.role.findUnique({ where: { code: r.code } });
    if (existing) {
      const updated = await prisma.role.update({
        where: { id: existing.id },
        data: { name: r.name, description: r.description, parentRoleId },
      });
      roleIdByCode.set(r.code, updated.id);
    } else {
      const created = await prisma.role.create({
        data: { code: r.code, name: r.name, description: r.description, parentRoleId },
      });
      roleIdByCode.set(r.code, created.id);
    }
  }

  const permIdByCode = new Map<string, number>();
  for (const p of DEFAULT_PERMISSIONS) {
    const existing = await prisma.permission.findUnique({ where: { code: p.code } });
    if (existing) {
      const updated = await prisma.permission.update({
        where: { id: existing.id },
        data: { module: p.module, action: p.action, description: p.description },
      });
      permIdByCode.set(p.code, updated.id);
    } else {
      const created = await prisma.permission.create({
        data: { code: p.code, module: p.module, action: p.action, description: p.description },
      });
      permIdByCode.set(p.code, created.id);
    }
  }

  let bindingsCount = 0;
  for (const [roleCode, permCodes] of Object.entries(ROLE_PERMISSION_MAP)) {
    const roleId = roleIdByCode.get(roleCode);
    if (!roleId) continue;
    for (const permCode of permCodes) {
      const permissionId = permIdByCode.get(permCode);
      if (!permissionId) continue;
      const existing = await prisma.rolePermission.findFirst({
        where: { roleId, permissionId },
      });
      if (!existing) {
        await prisma.rolePermission.create({ data: { roleId, permissionId } });
      }
      bindingsCount++;
    }
  }

  const adminUser = await prisma.user.findUnique({
    where: { email: "admin@hostelia.id" },
    select: { id: true },
  });
  const superAdminRoleId = roleIdByCode.get("super_admin");
  if (adminUser && superAdminRoleId) {
    const existingAssign = await prisma.userRoleAssignment.findFirst({
      where: { userId: adminUser.id, roleId: superAdminRoleId },
    });
    if (!existingAssign) {
      await prisma.userRoleAssignment.create({
        data: {
          userId: adminUser.id,
          roleId: superAdminRoleId,
          grantedById: adminUser.id,
          reason: "Default seed super_admin assignment",
        },
      });
    }
  }

  for (const promo of DEFAULT_PROMOS) {
    const existing = await prisma.promo.findUnique({ where: { code: promo.code } });
    if (existing) {
      await prisma.promo.update({
        where: { id: existing.id },
        data: {
          name: promo.name,
          discountType: promo.discountType,
          discountValue: promo.discountValue,
          maxUses: promo.maxUses,
          minNights: promo.minNights,
          validFrom: promo.validFrom,
          validUntil: promo.validUntil,
          isActive: promo.isActive,
        },
      });
    } else {
      await prisma.promo.create({
        data: {
          code: promo.code,
          name: promo.name,
          discountType: promo.discountType,
          discountValue: promo.discountValue,
          maxUses: promo.maxUses,
          minNights: promo.minNights,
          validFrom: promo.validFrom,
          validUntil: promo.validUntil,
          isActive: promo.isActive,
        },
      });
    }
  }

  return {
    roles: DEFAULT_ROLES.length,
    permissions: DEFAULT_PERMISSIONS.length,
    bindings: bindingsCount,
    promos: DEFAULT_PROMOS.length,
  };
}
