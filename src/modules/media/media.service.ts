import { createHmac, randomUUID } from "node:crypto";
import { env } from "../../config/env.js";
import { AppError } from "../../utils/AppError.js";

const DEFAULT_TOKEN_TTL_SECONDS = 30 * 60;

export interface ImageKitUploadAuthParams {
  token: string;
  expire: number;
  signature: string;
  publicKey: string;
  urlEndpoint: string;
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
