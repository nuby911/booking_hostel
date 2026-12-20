import type { PrismaClient } from "@prisma/client";
import type { NextFunction, Request, Response } from "express";
import { env } from "../config/env";
import { sendError } from "../utils/response";
import { sha256Hex } from "../utils/security";

const MUTATING_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);

/**
 * Logs mutating HTTP requests into `activity_logs` after response completion.
 */
export function activityLogger(
  req: Request,
  res: Response,
  next: NextFunction
): void {
  if (!MUTATING_METHODS.has(req.method)) {
    next();
    return;
  }

  const startedAt = Date.now();
  res.on("finish", () => {
    const prisma = req.app?.locals?.prisma as PrismaClient | undefined;
    if (!prisma?.activityLog?.create) return;

    const fullPath = req.originalUrl || req.path;
    const cleanPath = fullPath.split("?")[0] ?? fullPath;
    const action = `${req.method} ${cleanPath}`.slice(0, 80);
    void prisma.activityLog
      .create({
        data: {
          userId: req.user?.id ?? null,
          action,
          method: req.method.slice(0, 12),
          path: cleanPath.slice(0, 180),
          ipAddress: req.ip?.slice(0, 64) ?? null,
          metadata: {
            statusCode: res.statusCode,
            durationMs: Date.now() - startedAt,
            userAgent: req.get("user-agent")?.slice(0, 200) ?? null,
          },
        },
      })
      .catch(() => {});
  });

  next();
}

/**
 * Verifies CSRF tokens issued via `/api/auth/csrf-token` when `x-csrf-token`
 * or `x-csrf-enforce: true` is present, allowing Bearer-only API clients otherwise.
 */
export function verifyCsrfMiddleware(
  req: Request,
  res: Response,
  next: NextFunction
): void {
  if (!MUTATING_METHODS.has(req.method)) {
    next();
    return;
  }

  const enforceHeader = req.get("x-csrf-enforce") === "true";
  const provided = req.get("x-csrf-token");
  if (!enforceHeader && !provided) {
    next();
    return;
  }

  if (!provided || !provided.includes(".")) {
    sendError(res, "CSRF token tidak valid atau tidak ditemukan", 403);
    return;
  }

  const [nonce, sig] = provided.split(".", 2);
  if (!nonce || !sig) {
    sendError(res, "Format CSRF token tidak valid", 403);
    return;
  }

  const expectedForUser = sha256Hex(
    `${nonce}:${req.user?.jti ?? "anon"}:${env.JWT_SECRET}`
  ).slice(0, 32);
  const expectedAnon = sha256Hex(
    `${nonce}:anon:${env.JWT_SECRET}`
  ).slice(0, 32);

  if (sig !== expectedForUser && sig !== expectedAnon) {
    sendError(res, "CSRF token gagal diverifikasi", 403);
    return;
  }

  next();
}

/**
 * Authenticates programmatic callers via `x-api-key` header and populates `req.user`.
 */
export async function authenticateApiKey(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  const rawKey = req.get("x-api-key")?.trim();
  if (!rawKey) {
    next();
    return;
  }

  const prisma = req.app?.locals?.prisma as PrismaClient | undefined;
  if (!prisma?.apiKey?.findUnique) {
    next();
    return;
  }

  try {
    const keyHash = sha256Hex(rawKey);
    const keyRecord = await prisma.apiKey.findUnique({
      where: { keyHash },
    });

    if (!keyRecord || keyRecord.revokedAt) {
      sendError(res, "API key tidak valid atau sudah dicabut", 401);
      return;
    }

    const owner = await prisma.user.findUnique({
      where: { id: keyRecord.userId },
      select: { id: true, email: true, role: true, isActive: true, deletedAt: true },
    });

    if (!owner || !owner.isActive || owner.deletedAt) {
      sendError(res, "Akun pemilik API key tidak aktif", 403);
      return;
    }

    req.user = {
      id: owner.id,
      email: owner.email,
      role: owner.role,
    };

    void prisma.apiKey
      .update({
        where: { id: keyRecord.id },
        data: { lastUsedAt: new Date() },
      })
      .catch(() => {});

    next();
  } catch (err) {
    next(err);
  }
}
