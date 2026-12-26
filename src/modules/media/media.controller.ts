import type { RequestHandler } from "express";
import { sendResponse } from "../../utils/sendResponse.js";
import { generateImageKitUploadAuth } from "./media.service.js";

export const getImageKitAuthHandler: RequestHandler = (_req, res, next) => {
  try {
    const authParams = generateImageKitUploadAuth();
    sendResponse(
      res,
      200,
      "ImageKit upload authentication parameters generated",
      authParams
    );
  } catch (error) {
    next(error);
  }
};
