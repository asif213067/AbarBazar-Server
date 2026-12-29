import { z } from "zod";
import { PAYMENT_METHODS, PAYMENT_RECORD_STATUSES } from "./payment.model.js";

const objectIdRegex = /^[a-f\d]{24}$/i;

export const paymentIdParamsSchema = z.object({
  id: z.string().regex(objectIdRegex, "Invalid payment ID format"),
});

export const initiatePaymentSchema = z
  .object({
    orderId: z.string().regex(objectIdRegex, "Invalid order ID format"),
  })
  .strict();

export const listPaymentsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(10),
  status: z.enum(PAYMENT_RECORD_STATUSES).optional(),
  method: z.enum(PAYMENT_METHODS).optional(),
  search: z.string().trim().max(120).optional(),
  requiresManualReview: z
    .enum(["true", "false"])
    .transform((value) => value === "true")
    .optional(),
});

export const refundPaymentSchema = z
  .object({
    reason: z
      .string()
      .trim()
      .min(3, "Refund reason must be at least 3 characters")
      .max(500, "Refund reason must be at most 500 characters")
      .optional(),
  })
  .strict()
  .optional();
