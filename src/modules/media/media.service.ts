import { createHmac, randomUUID } from "node:crypto";
import { env } from "../../config/env.js";
import { AppError } from "../../utils/AppError.js";

const DEFAULT_TOKEN_TTL_SECONDS = 30 * 60;
const MAX_IMGBB_FILE_SIZE_BYTES = 32 * 1024 * 1024;
const ALLOWED_IMAGE_MIME_TYPES = new Set([
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/webp",
  "image/gif",
  "image/bmp",
  "image/avif",
]);

export interface ImageKitUploadAuthParams {
  token: string;
  expire: number;
  signature: string;
  publicKey: string;
  urlEndpoint: string;
}

export interface UploadedImageResult {
  url: string;
  fileId: string | null;
}

export function generateImageKitUploadAuth(
  overrideConfig?: {
    publicKey?: string | undefined;
    privateKey?: string | undefined;
    urlEndpoint?: string | undefined;
  }
): ImageKitUploadAuthParams {
  const publicKey = overrideConfig?.publicKey ?? env.IMAGEKIT_PUBLIC_KEY;
  const privateKey = overrideConfig?.privateKey ?? env.IMAGEKIT_PRIVATE_KEY;
  const urlEndpoint = overrideConfig?.urlEndpoint ?? env.IMAGEKIT_URL_ENDPOINT;

  if (!publicKey || !privateKey || !urlEndpoint) {
    throw new AppError(
      503,
      "ImageKit upload service is not configured on this server"
    );
  }

  const token = randomUUID();
  const expire = Math.floor(Date.now() / 1000) + DEFAULT_TOKEN_TTL_SECONDS;
  const signature = createHmac("sha1", privateKey)
    .update(`${token}${expire}`, "utf8")
    .digest("hex");

  return {
    token,
    expire,
    signature,
    publicKey,
    urlEndpoint,
  };
}

export async function uploadImageToImgBB(
  file: File,
  overrideConfig?: { apiKey?: string | undefined }
): Promise<UploadedImageResult> {
  const apiKey = overrideConfig?.apiKey ?? env.IMGBB_API_KEY;

  if (!apiKey) {
    throw new AppError(
      503,
      "ImgBB upload service is not configured on this server"
    );
  }

  const normalizedMime = file.type.toLowerCase().trim();
  if (!ALLOWED_IMAGE_MIME_TYPES.has(normalizedMime)) {
    throw new AppError(
      400,
      "Unsupported image format. Allowed formats: JPEG, PNG, WebP, GIF, BMP, AVIF."
    );
  }

  if (file.size <= 0) {
    throw new AppError(400, "Uploaded image file is empty.");
  }

  if (file.size > MAX_IMGBB_FILE_SIZE_BYTES) {
    throw new AppError(400, "Image file exceeds the maximum 32 MB size limit.");
  }

  const formData = new FormData();
  formData.append("key", apiKey);
  formData.append("image", file, file.name || "listing-image");

  let response: Response;
  try {
    response = await fetch("https://api.imgbb.com/1/upload", {
      method: "POST",
      body: formData,
      signal: AbortSignal.timeout(30_000),
    });
  } catch {
    throw new AppError(
      502,
      "Failed to connect to the ImgBB upload service. Please try again."
    );
  }

  const payload = (await response.json().catch(() => ({}))) as {
    success?: boolean;
    status?: number;
    data?: {
      id?: string;
      url?: string;
    };
    error?: {
      message?: string;
      code?: number;
    };
  };

  if (!response.ok || !payload.success || !payload.data?.url) {
    const providerMessage =
      payload.error?.message || "ImgBB rejected the image upload.";
    throw new AppError(
      response.status >= 400 && response.status < 500 ? response.status : 502,
      providerMessage
    );
  }

  return {
    url: payload.data.url,
    fileId: payload.data.id ?? null,
  };
}
