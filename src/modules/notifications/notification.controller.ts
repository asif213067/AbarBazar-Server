import type { RequestHandler } from "express";
import { AppError } from "../../utils/AppError.js";
import { sendResponse } from "../../utils/sendResponse.js";
import {
  deleteMyNotification,
  listMyNotifications,
  markAllNotificationsAsRead,
  markNotificationAsRead,
} from "./notification.service.js";
import { listNotificationsQuerySchema } from "./notification.validation.js";

export const getMyNotificationsHandler: RequestHandler = async (
  req,
  res,
  next
) => {
  try {
    if (!req.user) {
      throw new AppError(401, "Authentication required");
    }

    const query = listNotificationsQuerySchema.parse(req.query);
    const result = await listMyNotifications(req.user.id, query);

    sendResponse(
      res,
      200,
      "Notifications retrieved successfully",
      {
        notifications: result.notifications,
        unreadCount: result.unreadCount,
      },
      result.meta
    );
  } catch (error) {
    next(error);
  }
};

export const markReadHandler: RequestHandler = async (req, res, next) => {
  try {
    if (!req.user) {
      throw new AppError(401, "Authentication required");
    }

    const notification = await markNotificationAsRead(
      String(req.params.id),
      req.user.id
    );

    sendResponse(res, 200, "Notification marked as read", notification);
  } catch (error) {
    next(error);
  }
};

export const markAllReadHandler: RequestHandler = async (req, res, next) => {
  try {
    if (!req.user) {
      throw new AppError(401, "Authentication required");
    }

    const result = await markAllNotificationsAsRead(req.user.id);
    sendResponse(res, 200, "All notifications marked as read", result);
  } catch (error) {
    next(error);
  }
};

export const deleteNotificationHandler: RequestHandler = async (
  req,
  res,
  next
) => {
  try {
    if (!req.user) {
      throw new AppError(401, "Authentication required");
    }

    const deleted = await deleteMyNotification(
      String(req.params.id),
      req.user.id
    );

    sendResponse(res, 200, "Notification deleted successfully", deleted);
  } catch (error) {
    next(error);
  }
};
