import type { RequestHandler } from "express";
import { AppError } from "../../utils/AppError.js";
import { sendResponse } from "../../utils/sendResponse.js";
import {
  approveRefundRequest,
  createRefundRequest,
  listAdminRefundRequests,
  listMyRefundRequests,
  rejectRefundRequest,
} from "./refund.service.js";
import { listRefundRequestsQuerySchema } from "./refund.validation.js";
import type {
  AdminRefundDecisionInput,
  CreateRefundRequestInput,
} from "./refund.types.js";

export const createRefundRequestHandler: RequestHandler = async (
  req,
  res,
  next
) => {
  try {
    if (!req.user) {
      throw new AppError(401, "Authentication required");
    }

    const created = await createRefundRequest(
      req.user.id,
      req.body as CreateRefundRequestInput
    );

    sendResponse(
      res,
      201,
      "Refund request submitted successfully",
      created
    );
  } catch (error) {
    next(error);
  }
};

export const getMyRefundRequestsHandler: RequestHandler = async (
  req,
  res,
  next
) => {
  try {
    if (!req.user) {
      throw new AppError(401, "Authentication required");
    }

    const query = listRefundRequestsQuerySchema.parse(req.query);
    const result = await listMyRefundRequests(req.user.id, query);

    sendResponse(
      res,
      200,
      "Refund requests retrieved successfully",
      result.refundRequests,
      result.meta
    );
  } catch (error) {
    next(error);
  }
};

export const getAdminRefundRequestsHandler: RequestHandler = async (
  req,
  res,
  next
) => {
  try {
    const query = listRefundRequestsQuerySchema.parse(req.query);
    const result = await listAdminRefundRequests(query);

    sendResponse(
      res,
      200,
      "Admin refund requests retrieved successfully",
      result.refundRequests,
      result.meta
    );
  } catch (error) {
    next(error);
  }
};

export const approveRefundRequestHandler: RequestHandler = async (
  req,
  res,
  next
) => {
  try {
    if (!req.user) {
      throw new AppError(401, "Authentication required");
    }

    const result = await approveRefundRequest(
      String(req.params.id),
      req.user.id,
      (req.body ?? {}) as AdminRefundDecisionInput
    );

    sendResponse(
      res,
      200,
      result.alreadyProcessed
        ? "Refund request was already approved"
        : "Refund request approved (in-app status updated)",
      result.refundRequest
    );
  } catch (error) {
    next(error);
  }
};

export const rejectRefundRequestHandler: RequestHandler = async (
  req,
  res,
  next
) => {
  try {
    if (!req.user) {
      throw new AppError(401, "Authentication required");
    }

    const updated = await rejectRefundRequest(
      String(req.params.id),
      req.user.id,
      (req.body ?? {}) as AdminRefundDecisionInput
    );

    sendResponse(res, 200, "Refund request rejected", updated);
  } catch (error) {
    next(error);
  }
};
