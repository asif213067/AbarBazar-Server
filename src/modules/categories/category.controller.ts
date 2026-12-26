import type { RequestHandler } from "express";
import { sendResponse } from "../../utils/sendResponse.js";
import {
  createCategory,
  deleteCategory,
  getActiveCategoryByIdOrSlug,
  listActiveCategories,
  listAdminCategories,
  updateCategory,
  updateCategoryStatus,
} from "./category.service.js";
import { listAdminCategoriesQuerySchema } from "./category.validation.js";
import type {
  CreateCategoryInput,
  UpdateCategoryInput,
  UpdateCategoryStatusInput,
} from "./category.types.js";

export const getPublicCategories: RequestHandler = async (_req, res, next) => {
  try {
    const categories = await listActiveCategories();
    sendResponse(res, 200, "Categories retrieved successfully", categories);
  } catch (error) {
    next(error);
  }
};

export const getAllCategoriesForAdmin: RequestHandler = async (
  req,
  res,
  next
) => {
  try {
    const query = listAdminCategoriesQuerySchema.parse(req.query);
    const categories = await listAdminCategories(query);
    sendResponse(res, 200, "Categories retrieved successfully", categories);
  } catch (error) {
    next(error);
  }
};

export const getCategoryDetails: RequestHandler = async (req, res, next) => {
  try {
    const category = await getActiveCategoryByIdOrSlug(String(req.params.id));
    sendResponse(res, 200, "Category retrieved successfully", category);
  } catch (error) {
    next(error);
  }
};

export const createCategoryHandler: RequestHandler = async (req, res, next) => {
  try {
    const category = await createCategory(req.body as CreateCategoryInput);
    sendResponse(res, 201, "Category created successfully", category);
  } catch (error) {
    next(error);
  }
};

export const updateCategoryHandler: RequestHandler = async (req, res, next) => {
  try {
    const category = await updateCategory(
      String(req.params.id),
      req.body as UpdateCategoryInput
    );
    sendResponse(res, 200, "Category updated successfully", category);
  } catch (error) {
    next(error);
  }
};

export const updateCategoryStatusHandler: RequestHandler = async (
  req,
  res,
  next
) => {
  try {
    const { isActive } = req.body as UpdateCategoryStatusInput;
    const category = await updateCategoryStatus(
      String(req.params.id),
      isActive
    );
    sendResponse(
      res,
      200,
      `Category ${isActive ? "activated" : "deactivated"} successfully`,
      category
    );
  } catch (error) {
    next(error);
  }
};

export const deleteCategoryHandler: RequestHandler = async (req, res, next) => {
  try {
    const category = await deleteCategory(String(req.params.id));
    sendResponse(res, 200, "Category deleted successfully", category);
  } catch (error) {
    next(error);
  }
};
