import { z } from "zod";
import { ORDER_STATUSES, PAYMENT_STATUSES } from "./order.model.js";

const objectIdRegex = /^[a-f\d]{24}$/i;

export const orderIdParamsSchema = z.object({
  id: z.string().regex(objectIdRegex, "Invalid order ID format"),
});

const shippingAddressSchema = z
  .object({
    fullName: z
      .string()
      .trim()
      .min(2, "Full name must be at least 2 characters")
      .max(100, "Full name must be at most 100 characters"),
    phone: z
      .string()
      .trim()
      .min(6, "Phone number is too short")
      .max(25, "Phone number is too long"),
    addressLine: z
      .string()
      .trim()
      .min(5, "Address line must be at least 5 characters")
      .max(300, "Address line must be at most 300 characters"),
    city: z
      .string()
      .trim()
      .min(2, "City must be at least 2 characters")
      .max(100, "City must be at most 100 characters"),
    postalCode: z.string().trim().max(20).nullable().optional(),
    notes: z.string().trim().max(500).nullable().optional(),
  })
  .strict();

export const createOrderSchema = z
  .object({
    listingId: z.string().regex(objectIdRegex, "Invalid listing ID format"),
    shippingAddress: shippingAddressSchema,
  })
  .strict();

export const listOrdersQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(10),
  status: z.enum(ORDER_STATUSES).optional(),
  paymentStatus: z.enum(PAYMENT_STATUSES).optional(),
  search: z.string().trim().max(100).optional(),
  sort: z
    .enum(["newest", "oldest", "amount_asc", "amount_desc"])
    .optional(),
});
