import type { RequestHandler } from "express";
import type { UserRole } from "../constants/user.js";
import { AppError } from "../utils/AppError.js";

export const requireActiveAccount: RequestHandler = (req, _res, next) => {
  if (!req.user) {
    next(new AppError(401, "Authentication required"));
    return;
  }

  if (req.user.isBanned) {
    next(
      new AppError(
        403,
        "Your account has been banned. Please contact support for assistance."
      )
    );
    return;
  }

  next();
};

export function requireRole(...allowedRoles: UserRole[]): RequestHandler {
  return (req, _res, next) => {
    if (!req.user) {
      next(new AppError(401, "Authentication required"));
      return;
    }

    if (!allowedRoles.includes(req.user.role)) {
      next(
        new AppError(403, "You do not have permission to perform this action")
      );
      return;
    }

    next();
  };
}

export const requireAdmin: RequestHandler = requireRole("admin");

export const requireApprovedSeller: RequestHandler = (req, _res, next) => {
  if (!req.user) {
    next(new AppError(401, "Authentication required"));
    return;
  }

  if (req.user.role !== "seller" || req.user.sellerStatus !== "approved") {
    next(
      new AppError(
        403,
        "Approved seller access is required to perform this action"
      )
    );
    return;
  }

  next();
};

export const requireAdminOrApprovedSeller: RequestHandler = (
  req,
  _res,
  next
) => {
  if (!req.user) {
    next(new AppError(401, "Authentication required"));
    return;
  }

  const isAdmin = req.user.role === "admin";
  const isApprovedSeller =
    req.user.role === "seller" && req.user.sellerStatus === "approved";

  if (!isAdmin && !isApprovedSeller) {
    next(
      new AppError(
        403,
        "Admin or approved seller access is required to perform this action"
      )
    );
    return;
  }

  next();
};

export const requireCanPurchase: RequestHandler = (req, _res, next) => {
  if (!req.user) {
    next(new AppError(401, "Authentication required"));
    return;
  }

  if (req.user.role === "admin") {
    next(
      new AppError(
        403,
        "Administrators cannot purchase listings or initiate checkout"
      )
    );
    return;
  }

  const isBuyer = req.user.role === "user";
  const isApprovedSeller =
    req.user.role === "seller" && req.user.sellerStatus === "approved";

  if (!isBuyer && !isApprovedSeller) {
    next(
      new AppError(
        403,
        "Only buyers and approved sellers can purchase listings"
      )
    );
    return;
  }

  next();
};
