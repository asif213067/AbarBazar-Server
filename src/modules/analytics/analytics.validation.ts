import { z } from "zod";

export const trendRangeQuerySchema = z.object({
  months: z.coerce.number().int().min(1).max(24).default(12),
});

export const topSellersQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(20).default(5),
});
