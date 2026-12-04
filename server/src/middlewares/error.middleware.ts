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
  _req: Request,
  res: Response,
  next: NextFunction
): Response | void {
  if (res.headersSent) {
    return next(err);
  }

  if (err instanceof AppError) {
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

  if (env.NODE_ENV !== "test") {
    console.error(err);
  }

  return sendError(res, "Terjadi kesalahan pada server", 500);
}
