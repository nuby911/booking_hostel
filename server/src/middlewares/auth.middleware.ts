import type { NextFunction, Request, Response } from "express";
import type { PrismaClient, UserRole } from "@prisma/client";
import jwt from "jsonwebtoken";
import { env } from "../config/env";
import { sendError } from "../utils/response";

export interface AuthUser {
  id: number;
  email: string;
  role: UserRole;
  jti?: string;
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthUser;
    }
  }
}

function extractBearerToken(req: Request): string | null | "invalid" {
  const authHeader = req.headers.authorization;
  if (authHeader === undefined) {
    return null;
  }

  const trimmed = authHeader.trim();
  if (!trimmed) {
    return "invalid";
  }

  const parts = trimmed.split(/\s+/);
  if (parts.length !== 2 || parts[0].toLowerCase() !== "bearer" || !parts[1]) {
    return "invalid";
  }

  return parts[1];
}

function verifyToken(token: string): AuthUser {
  const decoded = jwt.verify(token, env.JWT_SECRET, {
    algorithms: ["HS256"],
  });

  if (typeof decoded !== "object" || decoded === null) {
    throw new Error("Invalid token payload");
  }

  const payload = decoded as jwt.JwtPayload & {
    email?: unknown;
    role?: unknown;
    jti?: unknown;
  };

  const id = Number(payload.sub);
  if (!Number.isInteger(id) || id <= 0) {
    throw new Error("Invalid token subject");
  }

  if (typeof payload.email !== "string" || !payload.email) {
    throw new Error("Invalid token email");
  }

  if (payload.role !== "admin" && payload.role !== "guest") {
    throw new Error("Invalid token role");
  }

  return {
    id,
    email: payload.email,
    role: payload.role,
    ...(typeof payload.jti === "string" && payload.jti ? { jti: payload.jti } : {}),
  };
}

async function isSessionActive(req: Request, user: AuthUser): Promise<boolean> {
  const prisma = req.app?.locals?.prisma as PrismaClient | undefined;
  if (!prisma) return true;

  if (user.jti) {
    const sess = await prisma.userSession.findUnique({
      where: { jti: user.jti },
      select: { revokedAt: true, expiresAt: true },
    });
    if (sess) {
      if (sess.revokedAt !== null || sess.expiresAt.getTime() <= Date.now()) {
        return false;
      }
    }
  }
  return true;
}

export async function requireAuth(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  const token = extractBearerToken(req);
  if (token === null && req.user) {
    next();
    return;
  }
  if (token === null) {
    sendError(res, "Autentikasi diperlukan", 401);
    return;
  }

  if (token === "invalid") {
    sendError(res, "Token tidak valid atau kedaluwarsa", 401);
    return;
  }

  try {
    const user = verifyToken(token);
    if (!(await isSessionActive(req, user))) {
      sendError(res, "Sesi telah dicabut atau kedaluwarsa", 401);
      return;
    }
    req.user = user;
    next();
  } catch {
    sendError(res, "Token tidak valid atau kedaluwarsa", 401);
  }
}

export async function optionalAuth(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  const token = extractBearerToken(req);
  if (token === null) {
    req.user = undefined;
    next();
    return;
  }

  if (token === "invalid") {
    sendError(res, "Token tidak valid atau kedaluwarsa", 401);
    return;
  }

  try {
    const user = verifyToken(token);
    if (!(await isSessionActive(req, user))) {
      sendError(res, "Sesi telah dicabut atau kedaluwarsa", 401);
      return;
    }
    req.user = user;
    next();
  } catch {
    sendError(res, "Token tidak valid atau kedaluwarsa", 401);
  }
}

export function requireAdmin(
  req: Request,
  res: Response,
  next: NextFunction
): void {
  if (!req.user) {
    sendError(res, "Autentikasi diperlukan", 401);
    return;
  }

  if (req.user.role !== "admin") {
    sendError(res, "Akses ditolak: hanya admin", 403);
    return;
  }

  next();
}

export async function resolveUserPermissionCodes(
  prisma: PrismaClient,
  userId: number
): Promise<Set<string>> {
  const now = new Date();
  const assignments = await prisma.userRoleAssignment.findMany({
    where: { userId },
    include: {
      role: {
        include: {
          permissions: { include: { permission: true } },
        },
      },
    },
  });

  const activeRoleIds = new Set<number>();
  for (const a of assignments) {
    if (a.expiresAt && a.expiresAt.getTime() <= now.getTime()) continue;
    activeRoleIds.add(a.roleId);
  }

  if (activeRoleIds.size === 0) return new Set();

  const allRoles = await prisma.role.findMany({
    include: { permissions: { include: { permission: true } } },
  });
  const roleById = new Map(allRoles.map((r) => [r.id, r]));

  const codes = new Set<string>();
  const visited = new Set<number>();
  const stack = Array.from(activeRoleIds);

  while (stack.length > 0) {
    const rid = stack.pop()!;
    if (visited.has(rid)) continue;
    visited.add(rid);
    const role = roleById.get(rid);
    if (!role) continue;

    for (const rp of role.permissions) {
      if (rp.permission?.code) codes.add(rp.permission.code);
    }
    if (role.parentRoleId) {
      stack.push(role.parentRoleId);
    }
  }

  return codes;
}

export function requirePermission(permissionCode: string) {
  return async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    if (!req.user) {
      sendError(res, "Autentikasi diperlukan", 401);
      return;
    }

    const prisma = req.app?.locals?.prisma as PrismaClient | undefined;
    if (prisma) {
      const perms = await resolveUserPermissionCodes(prisma, req.user.id);
      if (perms.has(permissionCode) || perms.has("*")) {
        next();
        return;
      }
      // If user has explicit dynamic roles assigned, enforce strictly; otherwise fall back to admin role
      const hasCustomAssignments =
        (await prisma.userRoleAssignment.count({ where: { userId: req.user.id } })) > 0;
      if (!hasCustomAssignments && req.user.role === "admin") {
        next();
        return;
      }
      sendError(res, `Izin tidak mencukupi (${permissionCode})`, 403);
      return;
    }

    if (req.user.role === "admin") {
      next();
      return;
    }
    sendError(res, `Izin tidak mencukupi (${permissionCode})`, 403);
  };
}
