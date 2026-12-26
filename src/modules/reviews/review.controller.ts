import type { RequestHandler } from "express";
import { AppError } from "../../utils/AppError.js";
import { sendResponse } from "../../utils/sendResponse.js";
import {
  createReview,
  deleteOwnReview,
  deleteReviewByAdmin,
  listAdminReviews,
  listListingReviews,
  listMyReviews,
  listSellerReviews,
  updateOwnReview,
} from "./review.service.js";
import { listReviewsQuerySchema } from "./review.validation.js";
import type { CreateReviewInput, UpdateReviewInput } from "./review.types.js";

export const createReviewHandler: RequestHandler = async (req, res, next) => {
  try {
    if (!req.user) {
      throw new AppError(401, "Authentication required");
    }

    const review = await createReview(
      req.user.id,
      req.body as CreateReviewInput
    );

    sendResponse(res, 201, "Review submitted successfully", review);
  } catch (error) {
    next(error);
  }
};

export const updateReviewHandler: RequestHandler = async (req, res, next) => {
  try {
    if (!req.user) {
      throw new AppError(401, "Authentication required");
    }

    const review = await updateOwnReview(
      String(req.params.id),
      req.user.id,
      req.body as UpdateReviewInput
    );

    sendResponse(res, 200, "Review updated successfully", review);
  } catch (error) {
    next(error);
  }
};

export const deleteReviewHandler: RequestHandler = async (req, res, next) => {
  try {
    if (!req.user) {
      throw new AppError(401, "Authentication required");
    }

    const review = await deleteOwnReview(String(req.params.id), req.user.id);

    sendResponse(res, 200, "Review deleted successfully", review);
  } catch (error) {
    next(error);
  }
};

export const getSellerReviewsHandler: RequestHandler = async (
  req,
  res,
  next
) => {
  try {
    const query = listReviewsQuerySchema.parse(req.query);
    const result = await listSellerReviews(String(req.params.sellerId), query);

    sendResponse(
      res,
      200,
      "Seller reviews retrieved successfully",
      {
        reviews: result.reviews,
        summary: result.summary,
      },
      result.meta
    );
  } catch (error) {
    next(error);
  }
};

export const getListingReviewsHandler: RequestHandler = async (
  req,
  res,
  next
) => {
  try {
    const query = listReviewsQuerySchema.parse(req.query);
    const result = await listListingReviews(
      String(req.params.listingId),
      query
    );

    sendResponse(
      res,
      200,
      "Listing reviews retrieved successfully",
      {
        reviews: result.reviews,
        summary: result.summary,
      },
      result.meta
    );
  } catch (error) {
    next(error);
  }
};

export const getMyReviewsHandler: RequestHandler = async (req, res, next) => {
  try {
    if (!req.user) {
      throw new AppError(401, "Authentication required");
    }

    const query = listReviewsQuerySchema.parse(req.query);
    const result = await listMyReviews(req.user.id, query);

    sendResponse(
      res,
      200,
      "Your reviews retrieved successfully",
      {
        reviews: result.reviews,
        summary: result.summary,
      },
      result.meta
    );
  } catch (error) {
    next(error);
  }
};

export const getAdminReviewsHandler: RequestHandler = async (
  req,
  res,
  next
) => {
  try {
    const query = listReviewsQuerySchema.parse(req.query);
    const result = await listAdminReviews(query);

    sendResponse(
      res,
      200,
      "Admin reviews retrieved successfully",
      {
        reviews: result.reviews,
        summary: result.summary,
      },
      result.meta
    );
  } catch (error) {
    next(error);
  }
};

export const adminDeleteReviewHandler: RequestHandler = async (
  req,
  res,
  next
) => {
  try {
    const review = await deleteReviewByAdmin(String(req.params.id));

    sendResponse(res, 200, "Review deleted by admin successfully", review);
  } catch (error) {
    next(error);
  }
};
