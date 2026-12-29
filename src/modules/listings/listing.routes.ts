import { Router } from "express";
import { requireAuth } from "../../middlewares/auth.middleware.js";
import {
  requireActiveAccount,
  requireAdmin,
  requireApprovedSeller,
} from "../../middlewares/role.middleware.js";
import { validateRequest } from "../../middlewares/validation.middleware.js";
import {
  approveListingHandler,
  createListingHandler,
  deleteListingHandler,
  featureListingHandler,
  getAdminListings,
  getFeaturedListings,
  getListingDetails,
  getMyListings,
  getPublicListings,
  rejectListingHandler,
  removeListingHandler,
  restoreListingHandler,
  updateAdminListingHandler,
  updateListingHandler,
} from "./listing.controller.js";
import {
  adminListingsQuerySchema,
  createListingSchema,
  featureListingBodySchema,
  featuredListingsQuerySchema,
  listingIdParamsSchema,
  myListingsQuerySchema,
  publicListingsQuerySchema,
  rejectListingBodySchema,
  removeListingBodySchema,
  updateListingSchema,
} from "./listing.validation.js";

const router = Router();

router.get(
  "/",
  validateRequest({ query: publicListingsQuerySchema }),
  getPublicListings
);

router.get(
  "/featured",
  validateRequest({ query: featuredListingsQuerySchema }),
  getFeaturedListings
);

router.get(
  "/my-listings",
  requireAuth,
  requireActiveAccount,
  requireApprovedSeller,
  validateRequest({ query: myListingsQuerySchema }),
  getMyListings
);

router.get(
  "/:id",
  validateRequest({ params: listingIdParamsSchema }),
  getListingDetails
);

router.post(
  "/",
  requireAuth,
  requireActiveAccount,
  requireApprovedSeller,
  validateRequest({ body: createListingSchema }),
  createListingHandler
);

router.patch(
  "/:id",
  requireAuth,
  requireActiveAccount,
  requireApprovedSeller,
  validateRequest({
    params: listingIdParamsSchema,
    body: updateListingSchema,
  }),
  updateListingHandler
);

router.delete(
  "/:id",
  requireAuth,
  requireActiveAccount,
  requireApprovedSeller,
  validateRequest({ params: listingIdParamsSchema }),
  deleteListingHandler
);

const adminRouter = Router();

adminRouter.use(requireAuth, requireActiveAccount, requireAdmin);

adminRouter.get(
  "/",
  validateRequest({ query: adminListingsQuerySchema }),
  getAdminListings
);

adminRouter.patch(
  "/:id",
  validateRequest({
    params: listingIdParamsSchema,
    body: updateListingSchema,
  }),
  updateAdminListingHandler
);

adminRouter.patch(
  "/:id/approve",
  validateRequest({ params: listingIdParamsSchema }),
  approveListingHandler
);

adminRouter.patch(
  "/:id/reject",
  validateRequest({
    params: listingIdParamsSchema,
    body: rejectListingBodySchema,
  }),
  rejectListingHandler
);

adminRouter.patch(
  "/:id/remove",
  validateRequest({
    params: listingIdParamsSchema,
    body: removeListingBodySchema,
  }),
  removeListingHandler
);

adminRouter.patch(
  "/:id/restore",
  validateRequest({ params: listingIdParamsSchema }),
  restoreListingHandler
);

adminRouter.patch(
  "/:id/feature",
  validateRequest({
    params: listingIdParamsSchema,
    body: featureListingBodySchema,
  }),
  featureListingHandler
);

export const listingRoutes = router;
export const adminListingRoutes = adminRouter;
