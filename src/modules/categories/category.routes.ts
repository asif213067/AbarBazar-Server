import { Router } from "express";
import { requireAuth } from "../../middlewares/auth.middleware.js";
import {
  requireActiveAccount,
  requireAdmin,
} from "../../middlewares/role.middleware.js";
import { validateRequest } from "../../middlewares/validation.middleware.js";
import {
  createCategoryHandler,
  deleteCategoryHandler,
  getAllCategoriesForAdmin,
  getCategoryDetails,
  getPublicCategories,
  updateCategoryHandler,
  updateCategoryStatusHandler,
} from "./category.controller.js";
import {
  categoryIdParamsSchema,
  createCategorySchema,
  listAdminCategoriesQuerySchema,
  updateCategorySchema,
  updateCategoryStatusSchema,
} from "./category.validation.js";

const router = Router();

router.get("/", getPublicCategories);

router.get(
  "/admin",
  requireAuth,
  requireActiveAccount,
  requireAdmin,
  validateRequest({ query: listAdminCategoriesQuerySchema }),
  getAllCategoriesForAdmin
);

router.get("/:id", getCategoryDetails);

router.post(
  "/",
  requireAuth,
  requireActiveAccount,
  requireAdmin,
  validateRequest({ body: createCategorySchema }),
  createCategoryHandler
);

router.patch(
  "/:id",
  requireAuth,
  requireActiveAccount,
  requireAdmin,
  validateRequest({
    params: categoryIdParamsSchema,
    body: updateCategorySchema,
  }),
  updateCategoryHandler
);

router.patch(
  "/:id/status",
  requireAuth,
  requireActiveAccount,
  requireAdmin,
  validateRequest({
    params: categoryIdParamsSchema,
    body: updateCategoryStatusSchema,
  }),
  updateCategoryStatusHandler
);

router.delete(
  "/:id",
  requireAuth,
  requireActiveAccount,
  requireAdmin,
  validateRequest({ params: categoryIdParamsSchema }),
  deleteCategoryHandler
);

export const categoryRoutes = router;
