import { Router } from "express";
import { requireAuth } from "../../middlewares/auth.middleware.js";
import {
  requireActiveAccount,
  requireAdmin,
} from "../../middlewares/role.middleware.js";
import { validateRequest } from "../../middlewares/validation.middleware.js";
import {
  getAdminPaymentsHandler,
  getMyPaymentsHandler,
  initiateSslCommerzHandler,
  initiateStripeCheckoutHandler,
  refundPaymentHandler,
  sslCommerzCancelHandler,
  sslCommerzFailHandler,
  sslCommerzIpnHandler,
  sslCommerzSuccessHandler,
  stripeWebhookHandler,
} from "./payment.controller.js";
import {
  initiatePaymentSchema,
  listPaymentsQuerySchema,
  paymentIdParamsSchema,
  refundPaymentSchema,
} from "./payment.validation.js";

const router = Router();

router.post(
  "/sslcommerz/initiate",
  requireAuth,
  requireActiveAccount,
  validateRequest({ body: initiatePaymentSchema }),
  initiateSslCommerzHandler
);

router.post("/sslcommerz/success", sslCommerzSuccessHandler);
router.post("/sslcommerz/fail", sslCommerzFailHandler);
router.post("/sslcommerz/cancel", sslCommerzCancelHandler);
router.post("/sslcommerz/ipn", sslCommerzIpnHandler);

router.post(
  "/stripe/checkout",
  requireAuth,
  requireActiveAccount,
  validateRequest({ body: initiatePaymentSchema }),
  initiateStripeCheckoutHandler
);

router.post("/stripe/webhook", stripeWebhookHandler);

router.get(
  "/my-payments",
  requireAuth,
  validateRequest({ query: listPaymentsQuerySchema }),
  getMyPaymentsHandler
);

const adminRouter = Router();

adminRouter.use(requireAuth, requireActiveAccount, requireAdmin);

adminRouter.get(
  "/",
  validateRequest({ query: listPaymentsQuerySchema }),
  getAdminPaymentsHandler
);

adminRouter.patch(
  "/:id/refund",
  validateRequest({
    params: paymentIdParamsSchema,
    body: refundPaymentSchema,
  }),
  refundPaymentHandler
);

export const paymentRoutes = router;
export const adminPaymentRoutes = adminRouter;
