import { Router } from "express";
import { requireAuth } from "../../middlewares/auth.middleware.js";
import {
  requireActiveAccount,
  requireAdmin,
} from "../../middlewares/role.middleware.js";
import { validateRequest } from "../../middlewares/validation.middleware.js";
import {
  banUserById,
  getMyProfile,
  getUserDetails,
  getUsers,
  patchMyProfile,
  promoteUserById,
  unbanUserById,
} from "./user.controller.js";
import {
  listUsersQuerySchema,
  updateMyProfileSchema,
  userIdParamsSchema,
} from "./user.validation.js";

const router = Router();

router.get("/me", requireAuth, getMyProfile);

router.patch(
  "/me",
  requireAuth,
  requireActiveAccount,
  validateRequest({ body: updateMyProfileSchema }),
  patchMyProfile
);

router.get(
  "/",
  requireAuth,
  requireActiveAccount,
  requireAdmin,
  validateRequest({ query: listUsersQuerySchema }),
  getUsers
);

router.get(
  "/:id",
  requireAuth,
  requireActiveAccount,
  requireAdmin,
  validateRequest({ params: userIdParamsSchema }),
  getUserDetails
);

router.patch(
  "/:id/ban",
  requireAuth,
  requireActiveAccount,
  requireAdmin,
  validateRequest({ params: userIdParamsSchema }),
  banUserById
);

router.patch(
  "/:id/unban",
  requireAuth,
  requireActiveAccount,
  requireAdmin,
  validateRequest({ params: userIdParamsSchema }),
  unbanUserById
);

router.patch(
  "/:id/promote",
  requireAuth,
  requireActiveAccount,
  requireAdmin,
  validateRequest({ params: userIdParamsSchema }),
  promoteUserById
);

export const userRoutes = router;
