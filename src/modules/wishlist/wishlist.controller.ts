import type { RequestHandler } from "express";
import { AppError } from "../../utils/AppError.js";
import { sendResponse } from "../../utils/sendResponse.js";
import {
  addToWishlist,
  getMyWishlist,
  removeFromWishlist,
} from "./wishlist.service.js";

export const getWishlistHandler: RequestHandler = async (req, res, next) => {
  try {
    if (!req.user) {
      throw new AppError(401, "Authentication required");
    }

    const items = await getMyWishlist(req.user.id);
    sendResponse(res, 200, "Wishlist retrieved successfully", items);
  } catch (error) {
    next(error);
  }
};

export const addWishlistItemHandler: RequestHandler = async (
  req,
  res,
  next
) => {
  try {
    if (!req.user) {
      throw new AppError(401, "Authentication required");
    }

    const item = await addToWishlist(req.user.id, String(req.params.listingId));
    sendResponse(res, 201, "Listing added to wishlist", item);
  } catch (error) {
    next(error);
  }
};

export const removeWishlistItemHandler: RequestHandler = async (
  req,
  res,
  next
) => {
  try {
    if (!req.user) {
      throw new AppError(401, "Authentication required");
    }

    const removed = await removeFromWishlist(
      req.user.id,
      String(req.params.listingId)
    );
    sendResponse(res, 200, "Listing removed from wishlist", removed);
  } catch (error) {
    next(error);
  }
};
