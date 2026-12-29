import type { RequestHandler } from "express";
import { AppError } from "../../utils/AppError.js";
import { sendResponse } from "../../utils/sendResponse.js";
import {
  approveListing,
  createListing,
  deleteSellerListing,
  getPublicListingById,
  listAdminListings,
  listFeaturedListings,
  listPublicListings,
  listSellerOwnListings,
  rejectListing,
  removeListingByAdmin,
  restoreListingByAdmin,
  setListingFeatured,
  updateListingByAdmin,
  updateSellerListing,
} from "./listing.service.js";
import {
  adminListingsQuerySchema,
  featuredListingsQuerySchema,
  myListingsQuerySchema,
  publicListingsQuerySchema,
} from "./listing.validation.js";
import type {
  CreateListingInput,
  FeatureListingInput,
  RejectListingInput,
  RemoveListingInput,
  UpdateListingInput,
} from "./listing.types.js";

export const getPublicListings: RequestHandler = async (req, res, next) => {
  try {
    const query = publicListingsQuerySchema.parse(req.query);
    const result = await listPublicListings(query);

    sendResponse(
      res,
      200,
      "Listings retrieved successfully",
      result.listings,
      result.meta
    );
  } catch (error) {
    next(error);
  }
};

export const getFeaturedListings: RequestHandler = async (req, res, next) => {
  try {
    const { limit } = featuredListingsQuerySchema.parse(req.query);
    const listings = await listFeaturedListings(limit);

    sendResponse(res, 200, "Featured listings retrieved successfully", listings);
  } catch (error) {
    next(error);
  }
};

export const getListingDetails: RequestHandler = async (req, res, next) => {
  try {
    const listing = await getPublicListingById(String(req.params.id));

    sendResponse(res, 200, "Listing retrieved successfully", listing);
  } catch (error) {
    next(error);
  }
};

export const getMyListings: RequestHandler = async (req, res, next) => {
  try {
    if (!req.user) {
      throw new AppError(401, "Authentication required");
    }

    const query = myListingsQuerySchema.parse(req.query);
    const result = await listSellerOwnListings(req.user.id, query);

    sendResponse(
      res,
      200,
      "Seller listings retrieved successfully",
      result.listings,
      result.meta
    );
  } catch (error) {
    next(error);
  }
};

export const createListingHandler: RequestHandler = async (req, res, next) => {
  try {
    if (!req.user) {
      throw new AppError(401, "Authentication required");
    }

    const listing = await createListing(
      req.user.id,
      req.body as CreateListingInput
    );

    sendResponse(
      res,
      201,
      "Listing submitted for admin approval",
      listing
    );
  } catch (error) {
    next(error);
  }
};

export const updateListingHandler: RequestHandler = async (req, res, next) => {
  try {
    if (!req.user) {
      throw new AppError(401, "Authentication required");
    }

    const listing = await updateSellerListing(
      String(req.params.id),
      req.user.id,
      req.body as UpdateListingInput
    );

    sendResponse(res, 200, "Listing updated successfully", listing);
  } catch (error) {
    next(error);
  }
};

export const deleteListingHandler: RequestHandler = async (req, res, next) => {
  try {
    if (!req.user) {
      throw new AppError(401, "Authentication required");
    }

    const listing = await deleteSellerListing(
      String(req.params.id),
      req.user.id
    );

    sendResponse(res, 200, "Listing deleted successfully", listing);
  } catch (error) {
    next(error);
  }
};

export const getAdminListings: RequestHandler = async (req, res, next) => {
  try {
    const query = adminListingsQuerySchema.parse(req.query);
    const result = await listAdminListings(query);

    sendResponse(
      res,
      200,
      "Admin listings retrieved successfully",
      result.listings,
      result.meta
    );
  } catch (error) {
    next(error);
  }
};

export const updateAdminListingHandler: RequestHandler = async (
  req,
  res,
  next
) => {
  try {
    const listing = await updateListingByAdmin(
      String(req.params.id),
      req.body as UpdateListingInput
    );

    sendResponse(res, 200, "Listing updated successfully", listing);
  } catch (error) {
    next(error);
  }
};

export const approveListingHandler: RequestHandler = async (req, res, next) => {
  try {
    if (!req.user) {
      throw new AppError(401, "Authentication required");
    }

    const listing = await approveListing(String(req.params.id), req.user.id);

    sendResponse(res, 200, "Listing approved successfully", listing);
  } catch (error) {
    next(error);
  }
};

export const rejectListingHandler: RequestHandler = async (req, res, next) => {
  try {
    if (!req.user) {
      throw new AppError(401, "Authentication required");
    }

    const body = (req.body ?? {}) as RejectListingInput;
    const listing = await rejectListing(
      String(req.params.id),
      req.user.id,
      body
    );

    sendResponse(res, 200, "Listing rejected successfully", listing);
  } catch (error) {
    next(error);
  }
};

export const removeListingHandler: RequestHandler = async (req, res, next) => {
  try {
    if (!req.user) {
      throw new AppError(401, "Authentication required");
    }

    const listing = await removeListingByAdmin(
      String(req.params.id),
      req.user.id,
      req.body as RemoveListingInput
    );

    sendResponse(res, 200, "Listing removed successfully", listing);
  } catch (error) {
    next(error);
  }
};

export const restoreListingHandler: RequestHandler = async (req, res, next) => {
  try {
    if (!req.user) {
      throw new AppError(401, "Authentication required");
    }

    const listing = await restoreListingByAdmin(
      String(req.params.id),
      req.user.id
    );

    sendResponse(
      res,
      200,
      "Listing restored and placed in pending review",
      listing
    );
  } catch (error) {
    next(error);
  }
};

export const featureListingHandler: RequestHandler = async (req, res, next) => {
  try {
    const { isFeatured } = req.body as FeatureListingInput;
    const listing = await setListingFeatured(
      String(req.params.id),
      isFeatured
    );

    sendResponse(
      res,
      200,
      `Listing ${isFeatured ? "featured" : "unfeatured"} successfully`,
      listing
    );
  } catch (error) {
    next(error);
  }
};
