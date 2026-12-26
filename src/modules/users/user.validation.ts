import { z } from "zod";
import { SELLER_STATUSES, USER_ROLES } from "../../constants/user.js";

const objectIdRegex = /^[a-f\d]{24}$/i;

export const userIdParamsSchema = z.object({
  id: z.string().regex(objectIdRegex, "Invalid user ID format"),
});

export const updateMyProfileSchema = z
  .object({
    name: z.string().trim().min(2, "Name must be at least 2 characters").max(100).optional(),
    phone: z.string().trim().min(6, "Phone number is too short").max(25).nullable().optional(),
    address: z.string().trim().min(3, "Address is too short").max(300).nullable().optional(),
    profileImage: z.url("Profile image must be a valid URL").nullable().optional(),
  })
  .strict()
  .refine(
    (data) => Object.keys(data).length > 0,
    "At least one profile field must be provided"
  );

export const listUsersQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(10),
  search: z.string().trim().max(100).optional(),
  role: z.enum(USER_ROLES).optional(),
  sellerStatus: z.enum(SELLER_STATUSES).optional(),
  isBanned: z
    .enum(["true", "false"])
    .transform((value) => value === "true")
    .optional(),
});
