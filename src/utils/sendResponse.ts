import type { Response } from "express";

export interface PaginationMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

interface SuccessResponsePayload<T> {
  success: true;
  message: string;
  data: T;
  meta?: PaginationMeta;
}

export function sendResponse<T>(
  res: Response,
  statusCode: number,
  message: string,
  data: T,
  meta?: PaginationMeta
): Response<SuccessResponsePayload<T>> {
  const payload: SuccessResponsePayload<T> = {
    success: true,
    message,
    data,
    ...(meta !== undefined ? { meta } : {}),
  };

  return res.status(statusCode).json(payload);
}
