import { z } from "zod";

const objectIdRegex = /^[a-f\d]{24}$/i;
const slugRegex = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export const categoryIdParamsSchema = z.object({
  id: z.string().regex(objectIdRegex, "Invalid category ID format"),
});

export const createCategorySchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(2, "Category name must be at least 2 characters")
      .max(80, "Category name must be at most 80 characters"),
    slug: z
      .string()
      .trim()
      .toLowerCase()
      .min(2, "Slug must be at least 2 characters")
      .max(100, "Slug must be at most 100 characters")
      .regex(
        slugRegex,
        "Slug must contain only lowercase letters, numbers, and hyphens"
      )
      .optional(),
    description: z
      .string()
      .trim()
      .max(500, "Description must be at most 500 characters")
      .optional(),
    image: z.url("Category image must be a valid URL").nullable().optional(),
    isActive: z.boolean().optional(),
  })
  .strict();

export const updateCategorySchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(2, "Category name must be at least 2 characters")
      .max(80, "Category name must be at most 80 characters")
      .optional(),
    slug: z
      .string()
      .trim()
      .toLowerCase()
      .min(2, "Slug must be at least 2 characters")
      .max(100, "Slug must be at most 100 characters")
      .regex(
        slugRegex,
        "Slug must contain only lowercase letters, numbers, and hyphens"
      )
      .optional(),
    description: z
      .string()
      .trim()
      .max(500, "Description must be at most 500 characters")
      .optional(),
    image: z.url("Category image must be a valid URL").nullable().optional(),
    isActive: z.boolean().optional(),
  })
  .strict()
  .refine(
    (data) => Object.keys(data).length > 0,
    "At least one category field must be provided"
  );

export const updateCategoryStatusSchema = z
  .object({
    isActive: z.boolean(),
  })
  .strict();

export const listAdminCategoriesQuerySchema = z.object({
  search: z.string().trim().max(80).optional(),
  isActive: z
    .enum(["true", "false"])
    .transform((value) => value === "true")
    .optional(),
});
