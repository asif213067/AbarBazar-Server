import { z } from "zod";

const objectIdRegex = /^[a-f\d]{24}$/i;

export const notificationIdParamsSchema = z.object({
  id: z.string().regex(objectIdRegex, "Invalid notification ID format"),
});

export const listNotificationsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20),
  isRead: z
    .enum(["true", "false"])
    .transform((value) => value === "true")
    .optional(),
});
