import { Router } from "express";
import { requireAuth } from "../../middlewares/auth.middleware.js";
import {
  requireActiveAccount,
  requireAdmin,
  requireApprovedSeller,
  requireCanPurchase,
} from "../../middlewares/role.middleware.js";
import { validateRequest } from "../../middlewares/validation.middleware.js";
import {
  cancelOrderHandler,
  confirmDeliveryHandler,
  createOrderHandler,
  getAdminOrdersHandler,
  getMyOrdersHandler,
  getOrderDetailsHandler,
  getSellerOrdersHandler,
  shipOrderHandler,
} from "./order.controller.js";
import {
  createOrderSchema,
  listOrdersQuerySchema,
  orderIdParamsSchema,
} from "./order.validation.js";

const router = Router();

router.post(
  "/",
  requireAuth,
  requireActiveAccount,
  requireCanPurchase,
  validateRequest({ body: createOrderSchema }),
  createOrderHandler
);

router.get(
  "/my-orders",
  requireAuth,
  validateRequest({ query: listOrdersQuerySchema }),
  getMyOrdersHandler
);

router.get(
  "/:id",
  requireAuth,
  validateRequest({ params: orderIdParamsSchema }),
  getOrderDetailsHandler
);

router.patch(
  "/:id/ship",
  requireAuth,
  requireActiveAccount,
  requireApprovedSeller,
  validateRequest({ params: orderIdParamsSchema }),
  shipOrderHandler
);

router.patch(
  "/:id/confirm-delivery",
  requireAuth,
  requireActiveAccount,
  validateRequest({ params: orderIdParamsSchema }),
  confirmDeliveryHandler
);

router.patch(
  "/:id/cancel",
  requireAuth,
  requireActiveAccount,
  validateRequest({ params: orderIdParamsSchema }),
  cancelOrderHandler
);

const sellerRouter = Router();

sellerRouter.get(
  "/",
  requireAuth,
  requireActiveAccount,
  requireApprovedSeller,
  validateRequest({ query: listOrdersQuerySchema }),
  getSellerOrdersHandler
);

const adminRouter = Router();

adminRouter.get(
  "/",
  requireAuth,
  requireActiveAccount,
  requireAdmin,
  validateRequest({ query: listOrdersQuerySchema }),
  getAdminOrdersHandler
);

export const orderRoutes = router;
export const sellerOrderRoutes = sellerRouter;
export const adminOrderRoutes = adminRouter;
