import { Router } from "express";
import { requireAuth } from "../../middlewares/auth.middleware.js";
import {
  requireActiveAccount,
  requireAdmin,
  requireApprovedSeller,
} from "../../middlewares/role.middleware.js";
import { validateRequest } from "../../middlewares/validation.middleware.js";
import {
  getAdminCategoriesHandler,
  getAdminListingsHandler,
  getAdminOrdersHandler,
  getAdminOverviewHandler,
  getAdminRevenueHandler,
  getAdminSellersHandler,
  getBuyerOverviewHandler,
  getSellerOverviewHandler,
} from "./analytics.controller.js";
import {
  topSellersQuerySchema,
  trendRangeQuerySchema,
} from "./analytics.validation.js";

const router = Router();

router.get(
  "/admin/overview",
  requireAuth,
  requireActiveAccount,
  requireAdmin,
  getAdminOverviewHandler
);

router.get(
  "/admin/revenue",
  requireAuth,
  requireActiveAccount,
  requireAdmin,
  validateRequest({ query: trendRangeQuerySchema }),
  getAdminRevenueHandler
);

router.get(
  "/admin/orders",
  requireAuth,
  requireActiveAccount,
  requireAdmin,
  validateRequest({ query: trendRangeQuerySchema }),
  getAdminOrdersHandler
);

router.get(
  "/admin/listings",
  requireAuth,
  requireActiveAccount,
  requireAdmin,
  getAdminListingsHandler
);

router.get(
  "/admin/categories",
  requireAuth,
  requireActiveAccount,
  requireAdmin,
  getAdminCategoriesHandler
);

router.get(
  "/admin/sellers",
  requireAuth,
  requireActiveAccount,
  requireAdmin,
  validateRequest({ query: topSellersQuerySchema }),
  getAdminSellersHandler
);

router.get(
  "/seller/overview",
  requireAuth,
  requireActiveAccount,
  requireApprovedSeller,
  validateRequest({ query: trendRangeQuerySchema }),
  getSellerOverviewHandler
);

router.get("/buyer/overview", requireAuth, getBuyerOverviewHandler);

export const analyticsRoutes = router;
