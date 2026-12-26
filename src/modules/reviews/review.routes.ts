import { Router } from "express";
import { requireAuth } from "../../middlewares/auth.middleware.js";
import {
  requireActiveAccount,
  requireAdmin,
} from "../../middlewares/role.middleware.js";
import { validateRequest } from "../../middlewares/validation.middleware.js";
import {
  adminDeleteReviewHandler,
  createReviewHandler,
  deleteReviewHandler,
  getAdminReviewsHandler,
  getListingReviewsHandler,
  getMyReviewsHandler,
  getSellerReviewsHandler,
  updateReviewHandler,
} from "./review.controller.js";
import {
  createReviewSchema,
  listingIdParamsSchema,
  listReviewsQuerySchema,
  reviewIdParamsSchema,
  sellerIdParamsSchema,
  updateReviewSchema,
} from "./review.validation.js";

const router = Router();

router.get(
  "/my-reviews",
  requireAuth,
  validateRequest({ query: listReviewsQuerySchema }),
  getMyReviewsHandler
);

router.get(
  "/seller/:sellerId",
  validateRequest({
    params: sellerIdParamsSchema,
    query: listReviewsQuerySchema,
  }),
  getSellerReviewsHandler
);

router.get(
  "/listing/:listingId",
  validateRequest({
    params: listingIdParamsSchema,
    query: listReviewsQuerySchema,
  }),
  getListingReviewsHandler
);

router.post(
  "/",
  requireAuth,
  requireActiveAccount,
  validateRequest({ body: createReviewSchema }),
  createReviewHandler
);

router.patch(
  "/:id",
  requireAuth,
  requireActiveAccount,
  validateRequest({
    params: reviewIdParamsSchema,
    body: updateReviewSchema,
  }),
  updateReviewHandler
);

router.delete(
  "/:id",
  requireAuth,
  requireActiveAccount,
  validateRequest({ params: reviewIdParamsSchema }),
  deleteReviewHandler
);

const adminRouter = Router();

adminRouter.use(requireAuth, requireActiveAccount, requireAdmin);

adminRouter.get(
  "/",
  validateRequest({ query: listReviewsQuerySchema }),
  getAdminReviewsHandler
);

adminRouter.delete(
  "/:id",
  validateRequest({ params: reviewIdParamsSchema }),
  adminDeleteReviewHandler
);

export const reviewRoutes = router;
export const adminReviewRoutes = adminRouter;
