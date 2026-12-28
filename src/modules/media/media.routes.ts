import express, { Router } from "express";
import { requireAuth } from "../../middlewares/auth.middleware.js";
import {
  requireActiveAccount,
  requireAdminOrApprovedSeller,
  requireApprovedSeller,
} from "../../middlewares/role.middleware.js";
import { createRateLimiter } from "../../middlewares/rateLimit.middleware.js";
import {
  getImageKitAuthHandler,
  uploadImgBBImageHandler,
} from "./media.controller.js";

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

router.post(
  "/upload",
  uploadAuthRateLimiter,
  requireAuth,
  requireActiveAccount,
  requireAdminOrApprovedSeller,
  express.raw({ type: "multipart/form-data", limit: "33mb" }),
  uploadImgBBImageHandler
);

export const mediaRoutes = router;
