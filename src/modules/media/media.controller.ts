import type { RequestHandler } from "express";
import { AppError } from "../../utils/AppError.js";
import { sendResponse } from "../../utils/sendResponse.js";
import {
  generateImageKitUploadAuth,
  uploadImageToImgBB,
} from "./media.service.js";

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

export const uploadImgBBImageHandler: RequestHandler = async (
  req,
  res,
  next
) => {
  try {
    const contentType = req.headers["content-type"];
    if (
      !contentType ||
      !contentType.toLowerCase().includes("multipart/form-data") ||
      !Buffer.isBuffer(req.body)
    ) {
      throw new AppError(
        400,
        "Request must be multipart/form-data containing an image file."
      );
    }

    const parsedForm = await new Response(new Uint8Array(req.body), {
      headers: { "content-type": contentType },
    }).formData();

    const entry = parsedForm.get("image") ?? parsedForm.get("file");
    if (!(entry instanceof File)) {
      throw new AppError(400, "No image file provided in the upload request.");
    }

    const uploaded = await uploadImageToImgBB(entry);
    sendResponse(res, 201, "Image uploaded successfully", uploaded);
  } catch (error) {
    next(error);
  }
};
