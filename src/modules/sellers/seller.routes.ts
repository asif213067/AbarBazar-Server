import { Router } from "express";
import { requireAuth } from "../../middlewares/auth.middleware.js";
import {
  requireActiveAccount,
  requireAdmin,
} from "../../middlewares/role.middleware.js";
import { validateRequest } from "../../middlewares/validation.middleware.js";
import {
  approveApplicationById,
  createSellerApplication,
  getApplications,
  getMyApplications,
  rejectApplicationById,
} from "./seller.controller.js";
import {
  applicationIdParamsSchema,
  listApplicationsQuerySchema,
  rejectApplicationBodySchema,
  submitSellerApplicationSchema,
} from "./seller.validation.js";

const router = Router();

router.post(
  "/applications",
  requireAuth,
  requireActiveAccount,
  validateRequest({ body: submitSellerApplicationSchema }),
  createSellerApplication
);

router.get("/applications/me", requireAuth, getMyApplications);

router.get(
  "/applications",
  requireAuth,
  requireActiveAccount,
  requireAdmin,
  validateRequest({ query: listApplicationsQuerySchema }),
  getApplications
);

router.patch(
  "/applications/:id/approve",
  requireAuth,
  requireActiveAccount,
  requireAdmin,
  validateRequest({ params: applicationIdParamsSchema }),
  approveApplicationById
);

router.patch(
  "/applications/:id/reject",
  requireAuth,
  requireActiveAccount,
  requireAdmin,
  validateRequest({
    params: applicationIdParamsSchema,
    body: rejectApplicationBodySchema,
  }),
  rejectApplicationById
);

export const sellerRoutes = router;
