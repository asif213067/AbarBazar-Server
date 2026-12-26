import { Router } from "express";
import { requireAuth } from "../../middlewares/auth.middleware.js";
import { requireActiveAccount } from "../../middlewares/role.middleware.js";
import { createRateLimiter } from "../../middlewares/rateLimit.middleware.js";
import { validateRequest } from "../../middlewares/validation.middleware.js";
import { assistantChatHandler } from "./aiAssistant.controller.js";
import { assistantChatSchema } from "./aiAssistant.validation.js";

const router = Router();

const aiRateLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 30,
  message:
    "Too many AbarBazar Assistant requests. Please wait a moment and try again.",
});

router.post(
  "/chat",
  aiRateLimiter,
  requireAuth,
  requireActiveAccount,
  validateRequest({ body: assistantChatSchema }),
  assistantChatHandler
);

export const aiAssistantRoutes = router;
