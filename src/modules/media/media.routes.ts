import { Router } from "express";
import { requireAuth } from "../../middlewares/auth.middleware.js";
import {
  requireActiveAccount,
  requireApprovedSeller,
} from "../../middlewares/role.middleware.js";
import { createRateLimiter } from "../../middlewares/rateLimit.middleware.js";
import { getImageKitAuthHandler } from "./media.controller.js";

const router = Router();

const uploadAuthRateLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 60,
  message: "Too many upload authorization requests. Please try again later.",
});

router.get(
  "/imagekit-auth",
  uploadAuthRateLimiter,
  requireAuth,
  requireActiveAccount,
  requireApprovedSeller,
  getImageKitAuthHandler
);

export const mediaRoutes = router;
