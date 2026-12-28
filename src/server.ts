import express from "express";
import cors from "cors";
import { toNodeHandler } from "better-auth/node";
import type { Server } from "node:http";
import { env } from "./config/env.js";
import { disconnectDatabase } from "./config/db.js";
import { initAuth } from "./lib/auth.js";
import { userRoutes } from "./modules/users/user.routes.js";
import { sellerRoutes } from "./modules/sellers/seller.routes.js";
import { categoryRoutes } from "./modules/categories/category.routes.js";
import {
  adminListingRoutes,
  listingRoutes,
} from "./modules/listings/listing.routes.js";
import {
  adminOrderRoutes,
  orderRoutes,
  sellerOrderRoutes,
} from "./modules/orders/order.routes.js";
import {
  adminPaymentRoutes,
  paymentRoutes,
} from "./modules/payments/payment.routes.js";
import {
  adminRefundRoutes,
  refundRoutes,
} from "./modules/refunds/refund.routes.js";
import { wishlistRoutes } from "./modules/wishlist/wishlist.routes.js";
import {
  adminReviewRoutes,
  reviewRoutes,
} from "./modules/reviews/review.routes.js";
import { analyticsRoutes } from "./modules/analytics/analytics.routes.js";
import { mediaRoutes } from "./modules/media/media.routes.js";
import { notificationRoutes } from "./modules/notifications/notification.routes.js";
import { aiAssistantRoutes } from "./modules/ai-assistant/aiAssistant.routes.js";
import {
  errorHandler,
  notFoundHandler,
} from "./middlewares/error.middleware.js";
import { createRateLimiter } from "./middlewares/rateLimit.middleware.js";

async function startServer(): Promise<void> {
  const auth = await initAuth();

  const app = express();

  if (env.NODE_ENV === "production") {
    app.set("trust proxy", 1);
  }

  app.use(
    cors({
      origin: env.CLIENT_URL,
      credentials: true,
    })
  );

  const authRateLimiter = createRateLimiter({
    windowMs: 15 * 60 * 1000,
    max: 100,
    message: "Too many authentication requests. Please try again later.",
  });

  app.all("/api/auth/{*any}", authRateLimiter, toNodeHandler(auth));

  // Stripe webhook requires the raw request body for HMAC signature verification.
  app.use(
    "/api/v1/payments/stripe/webhook",
    express.raw({ type: "application/json" })
  );

  app.use(express.json());
  app.use(express.urlencoded({ extended: true }));

  app.get("/", (_req, res) => {
    res.json({
      success: true,
      message: "AbarBazar API Server is running!",
    });
  });

  app.use("/api/v1/users", userRoutes);
  app.use("/api/v1/sellers", sellerRoutes);
  app.use("/api/v1/categories", categoryRoutes);
  app.use("/api/v1/listings", listingRoutes);
  app.use("/api/v1/admin/listings", adminListingRoutes);
  app.use("/api/v1/orders", orderRoutes);
  app.use("/api/v1/seller/orders", sellerOrderRoutes);
  app.use("/api/v1/admin/orders", adminOrderRoutes);
  app.use("/api/v1/payments", paymentRoutes);
  app.use("/api/v1/admin/payments", adminPaymentRoutes);
  app.use("/api/v1/refunds", refundRoutes);
  app.use("/api/v1/admin/refunds", adminRefundRoutes);
  app.use("/api/v1/wishlist", wishlistRoutes);
  app.use("/api/v1/reviews", reviewRoutes);
  app.use("/api/v1/admin/reviews", adminReviewRoutes);
  app.use("/api/v1/analytics", analyticsRoutes);
  app.use("/api/v1/media", mediaRoutes);
  app.use("/api/v1/notifications", notificationRoutes);
  app.use("/api/v1/ai-assistant", aiAssistantRoutes);

  app.use(notFoundHandler);
  app.use(errorHandler);

  const server: Server = app.listen(env.PORT, () => {
    console.log(`AbarBazar server running on http://localhost:${env.PORT}`);
  });

  let isShuttingDown = false;

  const shutdown = (signal: NodeJS.Signals): void => {
    if (isShuttingDown) {
      return;
    }

    isShuttingDown = true;
    console.log(`Received ${signal}. Shutting down gracefully...`);

    server.close(async (closeError) => {
      if (closeError) {
        console.error("Error closing HTTP server:", closeError);
      }

      try {
        await disconnectDatabase();
        process.exit(closeError ? 1 : 0);
      } catch (dbError) {
        console.error("Error disconnecting from MongoDB:", dbError);
        process.exit(1);
      }
    });
  };

  process.once("SIGINT", () => shutdown("SIGINT"));
  process.once("SIGTERM", () => shutdown("SIGTERM"));
}

startServer().catch(async (error: unknown) => {
  console.error("Failed to start AbarBazar server:", error);
  try {
    await disconnectDatabase();
  } catch {
    // Ignore disconnect errors during failed startup cleanup.
  }
  process.exit(1);
});
