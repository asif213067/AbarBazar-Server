import { Router } from "express";
import { requireAuth } from "../../middlewares/auth.middleware.js";
import { requireActiveAccount } from "../../middlewares/role.middleware.js";
import { validateRequest } from "../../middlewares/validation.middleware.js";
import {
  addWishlistItemHandler,
  getWishlistHandler,
  removeWishlistItemHandler,
} from "./wishlist.controller.js";
import { wishlistListingIdParamsSchema } from "./wishlist.validation.js";

const router = Router();

router.use(requireAuth);

router.get("/", getWishlistHandler);

router.post(
  "/:listingId",
  requireActiveAccount,
  validateRequest({ params: wishlistListingIdParamsSchema }),
  addWishlistItemHandler
);

router.delete(
  "/:listingId",
  requireActiveAccount,
  validateRequest({ params: wishlistListingIdParamsSchema }),
  removeWishlistItemHandler
);

export const wishlistRoutes = router;
