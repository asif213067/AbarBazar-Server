import { z } from "zod";

const objectIdRegex = /^[a-f\d]{24}$/i;

export const reviewIdParamsSchema = z.object({
  id: z.string().regex(objectIdRegex, "Invalid review ID format"),
});

export const sellerIdParamsSchema = z.object({
  sellerId: z.string().regex(objectIdRegex, "Invalid seller ID format"),
});

export const listingIdParamsSchema = z.object({
  listingId: z.string().regex(objectIdRegex, "Invalid listing ID format"),
});

export const createReviewSchema = z
  .object({
    orderId: z.string().regex(objectIdRegex, "Invalid order ID format"),
    rating: z
      .number()
      .int("Rating must be a whole number")
      .min(1, "Rating must be between 1 and 5")
      .max(5, "Rating must be between 1 and 5"),
    comment: z
      .string()
      .trim()
      .min(3, "Comment must be at least 3 characters")
      .max(1000, "Comment must be at most 1000 characters"),
  })
  .strict();

export const updateReviewSchema = z
  .object({
    rating: z
      .number()
      .int("Rating must be a whole number")
      .min(1, "Rating must be between 1 and 5")
      .max(5, "Rating must be between 1 and 5")
      .optional(),
    comment: z
      .string()
      .trim()
      .min(3, "Comment must be at least 3 characters")
      .max(1000, "Comment must be at most 1000 characters")
      .optional(),
  })
  .strict()
  .refine(
    (data) => Object.keys(data).length > 0,
    "At least one field (rating or comment) must be provided"
  );

export const listReviewsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(10),
});
