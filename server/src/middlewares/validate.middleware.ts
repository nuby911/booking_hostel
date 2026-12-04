import type { NextFunction, Request, Response } from "express";
import type { ZodTypeAny } from "zod";
import { sendError, type ValidationErrorItem } from "../utils/response";

export interface ValidationSchemas {
  body?: ZodTypeAny;
  query?: ZodTypeAny;
  params?: ZodTypeAny;
}

export interface ValidatedPayload<
  TBody = unknown,
  TQuery = unknown,
  TParams = unknown,
> {
  body: TBody;
  query: TQuery;
  params: TParams;
}

export function getValidated<
  TBody = unknown,
  TQuery = unknown,
  TParams = unknown,
>(res: Response): ValidatedPayload<TBody, TQuery, TParams> {
  return (res.locals.validated ?? {}) as ValidatedPayload<
    TBody,
    TQuery,
    TParams
  >;
}

export function validate(schemas: ValidationSchemas) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const errors: ValidationErrorItem[] = [];
    const existing = (res.locals.validated ?? {}) as Partial<ValidatedPayload>;
    const nextValidated: Partial<ValidatedPayload> = { ...existing };

    if (schemas.params) {
      const result = schemas.params.safeParse(req.params);
      if (!result.success) {
        for (const issue of result.error.issues) {
          errors.push({
            field: issue.path.join(".") || "params",
            message: issue.message,
          });
        }
      } else {
        nextValidated.params = result.data;
      }
    }

    if (schemas.query) {
      const result = schemas.query.safeParse(req.query);
      if (!result.success) {
        for (const issue of result.error.issues) {
          errors.push({
            field: issue.path.join(".") || "query",
            message: issue.message,
          });
        }
      } else {
        nextValidated.query = result.data;
      }
    }

    if (schemas.body) {
      const result = schemas.body.safeParse(req.body);
      if (!result.success) {
        for (const issue of result.error.issues) {
          errors.push({
            field: issue.path.join(".") || "body",
            message: issue.message,
          });
        }
      } else {
        nextValidated.body = result.data;
      }
    }

    if (errors.length > 0) {
      sendError(res, "Validasi input gagal", 400, errors);
      return;
    }

    res.locals.validated = nextValidated;
    next();
  };
}
