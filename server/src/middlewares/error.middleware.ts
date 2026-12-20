import type { PrismaClient } from "@prisma/client";
import type { NextFunction, Request, Response } from "express";
import { ZodError } from "zod";
import { env } from "../config/env";
import { sendError, type ValidationErrorItem } from "../utils/response";

export class AppError extends Error {
  public readonly status: number;
  public readonly errors?: ValidationErrorItem[];

  constructor(
    status: number,
    message: string,
    errors?: ValidationErrorItem[]
  ) {
    super(message);
    this.name = "AppError";
    this.status = status;
    this.errors = errors;
    Object.setPrototypeOf(this, AppError.prototype);
  }
}

export function notFoundHandler(_req: Request, res: Response): Response {
  return sendError(res, "Endpoint tidak ditemukan", 404);
}

export function errorHandler(
  err: unknown,
  req: Request,
  res: Response,
  next: NextFunction
): Response | void {
  if (res.headersSent) {
    return next(err);
  }

  const persistErrorLog = (statusCode: number, message: string) => {
    const prisma = req.app?.locals?.prisma as PrismaClient | undefined;
    if (!prisma?.errorLog?.create) return;
    const stack = err instanceof Error ? err.stack?.slice(0, 2000) ?? null : null;
    void prisma.errorLog
      .create({
        data: {
          userId: req.user?.id ?? null,
          method: req.method.slice(0, 12),
          path: (req.originalUrl || req.path).split("?")[0].slice(0, 180),
          statusCode,
          message: message.slice(0, 500),
          stack,
          context: {
            ip: req.ip ?? null,
            userAgent: req.get("user-agent")?.slice(0, 250) ?? null,
          },
        },
      })
      .catch(() => {});
  };

  if (err instanceof AppError) {
    if (err.status >= 500) {
      persistErrorLog(err.status, err.message);
    }
    return sendError(res, err.message, err.status, err.errors);
  }

  if (err instanceof ZodError) {
    const errors: ValidationErrorItem[] = err.issues.map((issue) => ({
      field: issue.path.join(".") || "body",
      message: issue.message,
    }));
    return sendError(res, "Validasi input gagal", 400, errors);
  }

  if (
    err instanceof SyntaxError &&
    "status" in err &&
    (err as { status?: number }).status === 400 &&
    "body" in err
  ) {
    return sendError(res, "Format JSON tidak valid", 400);
  }

  if (
    typeof err === "object" &&
    err !== null &&
    "code" in err &&
    (err as { code?: string }).code === "P2002"
  ) {
    return sendError(res, "Data sudah terdaftar", 409);
  }

  persistErrorLog(
    500,
    err instanceof Error ? err.message : "Terjadi kesalahan pada server"
  );

  if (env.NODE_ENV !== "test") {
    console.error(err);
  }

  return sendError(res, "Terjadi kesalahan pada server", 500);
}
