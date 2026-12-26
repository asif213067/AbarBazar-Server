import type { RequestHandler } from "express";
import { AppError } from "../../utils/AppError.js";
import { sendResponse } from "../../utils/sendResponse.js";
import {
  approveSellerApplication,
  getMySellerApplications,
  listSellerApplications,
  rejectSellerApplication,
  submitSellerApplication,
} from "./seller.service.js";
import { listApplicationsQuerySchema } from "./seller.validation.js";
import type {
  RejectSellerApplicationInput,
  SubmitSellerApplicationInput,
} from "./seller.types.js";

export const createSellerApplication: RequestHandler = async (
  req,
  res,
  next
) => {
  try {
    if (!req.user) {
      throw new AppError(401, "Authentication required");
    }

    const application = await submitSellerApplication(
      req.user,
      req.body as SubmitSellerApplicationInput
    );

    sendResponse(
      res,
      201,
      "Seller application submitted successfully",
      application
    );
  } catch (error) {
    next(error);
  }
};

export const getMyApplications: RequestHandler = async (req, res, next) => {
  try {
    if (!req.user) {
      throw new AppError(401, "Authentication required");
    }

    const applications = await getMySellerApplications(req.user.id);

    sendResponse(
      res,
      200,
      "Seller applications retrieved successfully",
      applications
    );
  } catch (error) {
    next(error);
  }
};

export const getApplications: RequestHandler = async (req, res, next) => {
  try {
    const query = listApplicationsQuerySchema.parse(req.query);
    const result = await listSellerApplications(query);

    sendResponse(
      res,
      200,
      "Seller applications retrieved successfully",
      result.applications,
      result.meta
    );
  } catch (error) {
    next(error);
  }
};

export const approveApplicationById: RequestHandler = async (
  req,
  res,
  next
) => {
  try {
    if (!req.user) {
      throw new AppError(401, "Authentication required");
    }

    const application = await approveSellerApplication(
      String(req.params.id),
      req.user.id
    );

    sendResponse(
      res,
      200,
      "Seller application approved successfully",
      application
    );
  } catch (error) {
    next(error);
  }
};

export const rejectApplicationById: RequestHandler = async (req, res, next) => {
  try {
    if (!req.user) {
      throw new AppError(401, "Authentication required");
    }

    const body = (req.body ?? {}) as RejectSellerApplicationInput;
    const application = await rejectSellerApplication(
      String(req.params.id),
      req.user.id,
      body
    );

    sendResponse(
      res,
      200,
      "Seller application rejected successfully",
      application
    );
  } catch (error) {
    next(error);
  }
};
