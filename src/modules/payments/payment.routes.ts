import { Router } from "express";
import { requireAuth } from "../../middlewares/auth.middleware.js";
import {
  requireActiveAccount,
  requireAdmin,
  requireCanPurchase,
} from "../../middlewares/role.middleware.js";
import { validateRequest } from "../../middlewares/validation.middleware.js";
import { createRateLimiter } from "../../middlewares/rateLimit.middleware.js";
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

const paymentInitRateLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 15,
  message: "Too many payment initiation attempts. Please try again later.",
});

router.post(
  "/sslcommerz/initiate",
  paymentInitRateLimiter,
  requireAuth,
  requireActiveAccount,
  requireCanPurchase,
  validateRequest({ body: initiatePaymentSchema }),
  initiateSslCommerzHandler
);

router.post("/sslcommerz/success", sslCommerzSuccessHandler);
router.post("/sslcommerz/fail", sslCommerzFailHandler);
router.post("/sslcommerz/cancel", sslCommerzCancelHandler);
router.post("/sslcommerz/ipn", sslCommerzIpnHandler);

router.post(
  "/stripe/checkout",
  paymentInitRateLimiter,
  requireAuth,
  requireActiveAccount,
  requireCanPurchase,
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
