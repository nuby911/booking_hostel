import type { Response } from "express";

export interface PaginationMeta {
  page: number;
  limit: number;
  total: number;
}

export interface ValidationErrorItem {
  field: string;
  message: string;
}

export interface SuccessEnvelope<T> {
  success: true;
  message: string;
  data: T;
  meta?: PaginationMeta;
}

export interface ErrorEnvelope {
  success: false;
  message: string;
  errors?: ValidationErrorItem[];
}

export function sendSuccess<T>(
  res: Response,
  data: T,
  message: string = "OK",
  status: number = 200,
  meta?: PaginationMeta
): Response {
  const body: SuccessEnvelope<T> = {
    success: true,
    message,
    data,
  };

  if (meta !== undefined) {
    body.meta = meta;
  }

  return res.status(status).json(body);
}

export function sendError(
  res: Response,
  message: string,
  status: number = 400,
  errors?: ValidationErrorItem[]
): Response {
  const body: ErrorEnvelope = {
    success: false,
    message,
  };

  if (errors && errors.length > 0) {
    body.errors = errors;
  }

  return res.status(status).json(body);
}
