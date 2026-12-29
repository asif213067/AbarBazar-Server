import type { RequestHandler } from "express";
import { AppError } from "../../utils/AppError.js";
import { sendResponse } from "../../utils/sendResponse.js";
import {
  getAdminListingsAnalytics,
  getAdminOrderTrends,
  getAdminOverviewAnalytics,
  getAdminRevenueTrends,
  getAdminSellersAnalytics,
  getBuyerOverviewAnalytics,
  getPopularCategoriesAnalytics,
  getSellerOverviewAnalytics,
} from "./analytics.service.js";
import {
  topSellersQuerySchema,
  trendRangeQuerySchema,
} from "./analytics.validation.js";

export const getAdminOverviewHandler: RequestHandler = async (
  _req,
  res,
  next
) => {
  try {
    const data = await getAdminOverviewAnalytics();
    sendResponse(res, 200, "Admin overview analytics retrieved", data);
  } catch (error) {
    next(error);
  }
};

export const getAdminRevenueHandler: RequestHandler = async (
  req,
  res,
  next
) => {
  try {
    const { months } = trendRangeQuerySchema.parse(req.query);
    const data = await getAdminRevenueTrends(months);
    sendResponse(res, 200, "Admin revenue trends retrieved", data);
  } catch (error) {
    next(error);
  }
};

export const getAdminOrdersHandler: RequestHandler = async (req, res, next) => {
  try {
    const { months } = trendRangeQuerySchema.parse(req.query);
    const data = await getAdminOrderTrends(months);
    sendResponse(res, 200, "Admin order trends retrieved", data);
  } catch (error) {
    next(error);
  }
};

export const getAdminListingsHandler: RequestHandler = async (
  _req,
  res,
  next
) => {
  try {
    const data = await getAdminListingsAnalytics();
    sendResponse(res, 200, "Admin listing analytics retrieved", data);
  } catch (error) {
    next(error);
  }
};

export const getAdminCategoriesHandler: RequestHandler = async (
  _req,
  res,
  next
) => {
  try {
    const data = await getPopularCategoriesAnalytics();
    sendResponse(res, 200, "Popular categories analytics retrieved", data);
  } catch (error) {
    next(error);
  }
};

export const getAdminSellersHandler: RequestHandler = async (
  req,
  res,
  next
) => {
  try {
    const { limit } = topSellersQuerySchema.parse(req.query);
    const data = await getAdminSellersAnalytics(limit);
    sendResponse(res, 200, "Admin seller analytics retrieved", data);
  } catch (error) {
    next(error);
  }
};

export const getSellerOverviewHandler: RequestHandler = async (
  req,
  res,
  next
) => {
  try {
    if (!req.user) {
      throw new AppError(401, "Authentication required");
    }

    const { months } = trendRangeQuerySchema.parse(req.query);
    const data = await getSellerOverviewAnalytics(req.user.id, months);
    sendResponse(res, 200, "Seller overview analytics retrieved", data);
  } catch (error) {
    next(error);
  }
};

export const getBuyerOverviewHandler: RequestHandler = async (
  req,
  res,
  next
) => {
  try {
    if (!req.user) {
      throw new AppError(401, "Authentication required");
    }

    const data = await getBuyerOverviewAnalytics(req.user.id);
    sendResponse(res, 200, "Buyer overview analytics retrieved", data);
  } catch (error) {
    next(error);
  }
};
