import type { NextFunction, Request, Response } from "express";
import type { UserRole } from "@prisma/client";
import jwt from "jsonwebtoken";
import { env } from "../config/env";
import { sendError } from "../utils/response";

export interface AuthUser {
  id: number;
  email: string;
  role: UserRole;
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
  };
}

export function requireAuth(
  req: Request,
  res: Response,
  next: NextFunction
): void {
  const token = extractBearerToken(req);
  if (token === null) {
    sendError(res, "Autentikasi diperlukan", 401);
    return;
  }

  if (token === "invalid") {
    sendError(res, "Token tidak valid atau kedaluwarsa", 401);
    return;
  }

  try {
    req.user = verifyToken(token);
    next();
  } catch {
    sendError(res, "Token tidak valid atau kedaluwarsa", 401);
  }
}

export function optionalAuth(
  req: Request,
  res: Response,
  next: NextFunction
): void {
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
    req.user = verifyToken(token);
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
