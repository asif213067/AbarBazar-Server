import { z } from "zod";
import {
  REFUND_REASONS,
  REFUND_REQUEST_STATUSES,
} from "./refund.model.js";

const objectIdRegex = /^[a-f\d]{24}$/i;

export const refundRequestIdParamsSchema = z.object({
  id: z.string().regex(objectIdRegex, "Invalid refund request ID format"),
});

export const createRefundRequestSchema = z
  .object({
    orderId: z.string().regex(objectIdRegex, "Invalid order ID format"),
    reason: z.enum(REFUND_REASONS),
    explanation: z
      .string()
      .trim()
      .max(1000, "Explanation must be at most 1000 characters")
      .optional(),
  })
  .strict();

export const adminRefundDecisionSchema = z
  .object({
    adminNote: z
      .string()
      .trim()
      .max(500, "Decision note must be at most 500 characters")
      .optional(),
  })
  .strict()
  .optional();

export const listRefundRequestsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(10),
  status: z.enum(REFUND_REQUEST_STATUSES).optional(),
});
