import { z } from "zod";
import { LISTING_CONDITIONS, LISTING_STATUSES } from "./listing.model.js";

const objectIdRegex = /^[a-f\d]{24}$/i;

const LISTING_SORTS = [
  "newest",
  "price_asc",
  "price_desc",
  "most_viewed",
] as const;

const listingImageSchema = z
  .object({
    url: z
      .url("Image URL must be a valid URL")
      .refine(
        (val) => val.startsWith("https://") || val.startsWith("http://"),
        "Image URL must use http or https protocol"
      ),
    fileId: z.string().trim().min(1).max(200).nullable().optional(),
  })
  .strict();

export const listingIdParamsSchema = z.object({
  id: z.string().regex(objectIdRegex, "Invalid listing ID format"),
});

export const createListingSchema = z
  .object({
    title: z
      .string()
      .trim()
      .min(3, "Title must be at least 3 characters")
      .max(120, "Title must be at most 120 characters"),
    description: z
      .string()
      .trim()
      .min(10, "Description must be at least 10 characters")
      .max(3000, "Description must be at most 3000 characters"),
    images: z
      .array(listingImageSchema)
      .min(1, "At least one product image is required")
      .max(8, "At most 8 product images are allowed"),
    price: z.coerce
      .number()
      .finite("Price must be a valid number")
      .positive("Price must be greater than 0"),
    categoryId: z.string().regex(objectIdRegex, "Invalid category ID format"),
    condition: z.enum(LISTING_CONDITIONS),
    location: z
      .string()
      .trim()
      .min(2, "Location must be at least 2 characters")
      .max(100, "Location must be at most 100 characters"),
  })
  .strict();

export const updateListingSchema = z
  .object({
    title: z
      .string()
      .trim()
      .min(3, "Title must be at least 3 characters")
      .max(120, "Title must be at most 120 characters")
      .optional(),
    description: z
      .string()
      .trim()
      .min(10, "Description must be at least 10 characters")
      .max(3000, "Description must be at most 3000 characters")
      .optional(),
    images: z
      .array(listingImageSchema)
      .min(1, "At least one product image is required")
      .max(8, "At most 8 product images are allowed")
      .optional(),
    price: z.coerce
      .number()
      .finite("Price must be a valid number")
      .positive("Price must be greater than 0")
      .optional(),
    categoryId: z
      .string()
      .regex(objectIdRegex, "Invalid category ID format")
      .optional(),
    condition: z.enum(LISTING_CONDITIONS).optional(),
    location: z
      .string()
      .trim()
      .min(2, "Location must be at least 2 characters")
      .max(100, "Location must be at most 100 characters")
      .optional(),
  })
  .strict()
  .refine(
    (data) => Object.keys(data).length > 0,
    "At least one listing field must be provided"
  );

export const publicListingsQuerySchema = z
  .object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(50).default(12),
    search: z.string().trim().max(120).optional(),
    category: z.string().trim().max(100).optional(),
    minPrice: z.coerce.number().finite().min(0).optional(),
    maxPrice: z.coerce.number().finite().min(0).optional(),
    condition: z.enum(LISTING_CONDITIONS).optional(),
    location: z.string().trim().max(100).optional(),
    sort: z.enum(LISTING_SORTS).default("newest"),
  })
  .refine(
    (data) =>
      data.minPrice === undefined ||
      data.maxPrice === undefined ||
      data.minPrice <= data.maxPrice,
    { message: "minPrice cannot be greater than maxPrice", path: ["minPrice"] }
  );

export const featuredListingsQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(24).default(8),
});

export const myListingsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(12),
  status: z.enum(LISTING_STATUSES).optional(),
});

export const adminListingsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  search: z.string().trim().max(120).optional(),
  category: z.string().trim().max(100).optional(),
  status: z.enum(LISTING_STATUSES).optional(),
  isFeatured: z
    .enum(["true", "false"])
    .transform((value) => value === "true")
    .optional(),
  sort: z.enum(LISTING_SORTS).default("newest"),
});

export const rejectListingBodySchema = z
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

export const removeListingBodySchema = z
  .object({
    removalReason: z
      .string()
      .trim()
      .min(5, "Removal reason must be at least 5 characters")
      .max(500, "Removal reason must be at most 500 characters"),
  })
  .strict();

export const featureListingBodySchema = z
  .object({
    isFeatured: z.boolean(),
  })
  .strict();
