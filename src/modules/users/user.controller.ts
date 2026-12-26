import type { RequestHandler } from "express";
import { AppError } from "../../utils/AppError.js";
import { sendResponse } from "../../utils/sendResponse.js";
import {
  banUser,
  getRequiredUserById,
  listUsers,
  promoteUserToSeller,
  unbanUser,
  updateOwnProfile,
} from "./user.service.js";
import { listUsersQuerySchema } from "./user.validation.js";
import type { UpdateProfileInput } from "./user.types.js";

export const getMyProfile: RequestHandler = async (req, res, next) => {
  try {
    if (!req.user) {
      throw new AppError(401, "Authentication required");
    }

    sendResponse(res, 200, "Profile retrieved successfully", req.user);
  } catch (error) {
    next(error);
  }
};

export const patchMyProfile: RequestHandler = async (req, res, next) => {
  try {
    if (!req.user) {
      throw new AppError(401, "Authentication required");
    }

    const updatedUser = await updateOwnProfile(
      req.user.id,
      req.body as UpdateProfileInput
    );

    sendResponse(res, 200, "Profile updated successfully", updatedUser);
  } catch (error) {
    next(error);
  }
};

export const getUsers: RequestHandler = async (req, res, next) => {
  try {
    const query = listUsersQuerySchema.parse(req.query);
    const result = await listUsers(query);

    sendResponse(
      res,
      200,
      "Users retrieved successfully",
      result.users,
      result.meta
    );
  } catch (error) {
    next(error);
  }
};

export const getUserDetails: RequestHandler = async (req, res, next) => {
  try {
    const user = await getRequiredUserById(String(req.params.id));

    sendResponse(res, 200, "User retrieved successfully", user);
  } catch (error) {
    next(error);
  }
};

export const banUserById: RequestHandler = async (req, res, next) => {
  try {
    if (!req.user) {
      throw new AppError(401, "Authentication required");
    }

    const user = await banUser(String(req.params.id), req.user.id);

    sendResponse(res, 200, "User banned successfully", user);
  } catch (error) {
    next(error);
  }
};

export const unbanUserById: RequestHandler = async (req, res, next) => {
  try {
    const user = await unbanUser(String(req.params.id));

    sendResponse(res, 200, "User unbanned successfully", user);
  } catch (error) {
    next(error);
  }
};

export const promoteUserById: RequestHandler = async (req, res, next) => {
  try {
    const user = await promoteUserToSeller(String(req.params.id));

    sendResponse(res, 200, "User promoted to seller successfully", user);
  } catch (error) {
    next(error);
  }
};
