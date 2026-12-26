import type { RequestHandler } from "express";
import type { ZodType } from "zod";
import { AppError, type FieldError } from "../utils/AppError.js";

interface RequestValidationSchemas {
  body?: ZodType;
  params?: ZodType;
  query?: ZodType;
}

export function validateRequest(
  schemas: RequestValidationSchemas
): RequestHandler {
  return (req, _res, next) => {
    const fieldErrors: FieldError[] = [];

    if (schemas.params) {
      const parsed = schemas.params.safeParse(req.params);
      if (!parsed.success) {
        for (const issue of parsed.error.issues) {
          fieldErrors.push({
            field: issue.path.length > 0 ? issue.path.join(".") : "params",
            message: issue.message,
          });
        }
      }
    }

    if (schemas.query) {
      const parsed = schemas.query.safeParse(req.query);
      if (!parsed.success) {
        for (const issue of parsed.error.issues) {
          fieldErrors.push({
            field: issue.path.length > 0 ? issue.path.join(".") : "query",
            message: issue.message,
          });
        }
      }
    }

    if (schemas.body) {
      const parsed = schemas.body.safeParse(req.body);
      if (!parsed.success) {
        for (const issue of parsed.error.issues) {
          fieldErrors.push({
            field: issue.path.length > 0 ? issue.path.join(".") : "body",
            message: issue.message,
          });
        }
      } else {
        req.body = parsed.data;
      }
    }

    if (fieldErrors.length > 0) {
      next(new AppError(400, "Validation failed", fieldErrors));
      return;
    }

    next();
  };
}
