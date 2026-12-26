import { z } from "zod";
import { SELLER_STATUSES } from "../../constants/user.js";

const objectIdRegex = /^[a-f\d]{24}$/i;

export const applicationIdParamsSchema = z.object({
  id: z.string().regex(objectIdRegex, "Invalid application ID format"),
});

export const submitSellerApplicationSchema = z
  .object({
    businessName: z
      .string()
      .trim()
      .min(2, "Business name must be at least 2 characters")
      .max(100, "Business name must be at most 100 characters"),
    businessDescription: z
      .string()
      .trim()
      .min(10, "Business description must be at least 10 characters")
      .max(1000, "Business description must be at most 1000 characters"),
    nidOrDocument: z
      .string()
      .trim()
      .min(3, "NID or supporting document reference is required")
      .max(500, "Document reference is too long"),
  })
  .strict();

export const listApplicationsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(10),
  status: z.enum(SELLER_STATUSES).optional(),
});

export const rejectApplicationBodySchema = z
  .object({
    rejectionReason: z
      .string()
      .trim()
      .min(3, "Rejection reason must be at least 3 characters")
      .max(500, "Rejection reason must be at most 500 characters")
      .optional(),
  })
  .strict()
  .optional();
