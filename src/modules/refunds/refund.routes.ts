import { Router } from "express";
import { requireAuth } from "../../middlewares/auth.middleware.js";
import {
  requireActiveAccount,
  requireAdmin,
} from "../../middlewares/role.middleware.js";
import { validateRequest } from "../../middlewares/validation.middleware.js";
import {
  approveRefundRequestHandler,
  createRefundRequestHandler,
  getAdminRefundRequestsHandler,
  getMyRefundRequestsHandler,
  rejectRefundRequestHandler,
} from "./refund.controller.js";
import {
  adminRefundDecisionSchema,
  createRefundRequestSchema,
  listRefundRequestsQuerySchema,
  refundRequestIdParamsSchema,
} from "./refund.validation.js";

const router = Router();

router.post(
  "/",
  requireAuth,
  requireActiveAccount,
  validateRequest({ body: createRefundRequestSchema }),
  createRefundRequestHandler
);

router.get(
  "/my-requests",
  requireAuth,
  validateRequest({ query: listRefundRequestsQuerySchema }),
  getMyRefundRequestsHandler
);

const adminRouter = Router();

adminRouter.use(requireAuth, requireActiveAccount, requireAdmin);

adminRouter.get(
  "/",
  validateRequest({ query: listRefundRequestsQuerySchema }),
  getAdminRefundRequestsHandler
);

adminRouter.patch(
  "/:id/approve",
  validateRequest({
    params: refundRequestIdParamsSchema,
    body: adminRefundDecisionSchema,
  }),
  approveRefundRequestHandler
);

adminRouter.patch(
  "/:id/reject",
  validateRequest({
    params: refundRequestIdParamsSchema,
    body: adminRefundDecisionSchema,
  }),
  rejectRefundRequestHandler
);

export const refundRoutes = router;
export const adminRefundRoutes = adminRouter;
