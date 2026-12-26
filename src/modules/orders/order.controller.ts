import type { RequestHandler } from "express";
import { AppError } from "../../utils/AppError.js";
import { sendResponse } from "../../utils/sendResponse.js";
import {
  cancelOrder,
  confirmOrderDelivery,
  createOrder,
  getAuthorizedOrderById,
  listAdminOrders,
  listBuyerOrders,
  listSellerOrders,
  shipOrder,
} from "./order.service.js";
import { listOrdersQuerySchema } from "./order.validation.js";
import type { CreateOrderInput } from "./order.types.js";

export const createOrderHandler: RequestHandler = async (req, res, next) => {
  try {
    if (!req.user) {
      throw new AppError(401, "Authentication required");
    }

    const order = await createOrder(req.user, req.body as CreateOrderInput);

    sendResponse(res, 201, "Order created successfully", order);
  } catch (error) {
    next(error);
  }
};

export const getMyOrdersHandler: RequestHandler = async (req, res, next) => {
  try {
    if (!req.user) {
      throw new AppError(401, "Authentication required");
    }

    const query = listOrdersQuerySchema.parse(req.query);
    const result = await listBuyerOrders(req.user.id, query);

    sendResponse(
      res,
      200,
      "Orders retrieved successfully",
      result.orders,
      result.meta
    );
  } catch (error) {
    next(error);
  }
};

export const getSellerOrdersHandler: RequestHandler = async (
  req,
  res,
  next
) => {
  try {
    if (!req.user) {
      throw new AppError(401, "Authentication required");
    }

    const query = listOrdersQuerySchema.parse(req.query);
    const result = await listSellerOrders(req.user.id, query);

    sendResponse(
      res,
      200,
      "Seller orders retrieved successfully",
      result.orders,
      result.meta
    );
  } catch (error) {
    next(error);
  }
};

export const getAdminOrdersHandler: RequestHandler = async (req, res, next) => {
  try {
    const query = listOrdersQuerySchema.parse(req.query);
    const result = await listAdminOrders(query);

    sendResponse(
      res,
      200,
      "Admin orders retrieved successfully",
      result.orders,
      result.meta
    );
  } catch (error) {
    next(error);
  }
};

export const getOrderDetailsHandler: RequestHandler = async (
  req,
  res,
  next
) => {
  try {
    if (!req.user) {
      throw new AppError(401, "Authentication required");
    }

    const order = await getAuthorizedOrderById(String(req.params.id), req.user);

    sendResponse(res, 200, "Order retrieved successfully", order);
  } catch (error) {
    next(error);
  }
};

export const shipOrderHandler: RequestHandler = async (req, res, next) => {
  try {
    if (!req.user) {
      throw new AppError(401, "Authentication required");
    }

    const order = await shipOrder(String(req.params.id), req.user.id);

    sendResponse(res, 200, "Order marked as shipped", order);
  } catch (error) {
    next(error);
  }
};

export const confirmDeliveryHandler: RequestHandler = async (
  req,
  res,
  next
) => {
  try {
    if (!req.user) {
      throw new AppError(401, "Authentication required");
    }

    const order = await confirmOrderDelivery(
      String(req.params.id),
      req.user.id
    );

    sendResponse(res, 200, "Order delivery confirmed", order);
  } catch (error) {
    next(error);
  }
};

export const cancelOrderHandler: RequestHandler = async (req, res, next) => {
  try {
    if (!req.user) {
      throw new AppError(401, "Authentication required");
    }

    const order = await cancelOrder(String(req.params.id), req.user);

    sendResponse(res, 200, "Order cancelled successfully", order);
  } catch (error) {
    next(error);
  }
};
