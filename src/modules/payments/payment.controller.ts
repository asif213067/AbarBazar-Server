import type { RequestHandler } from "express";
import { env } from "../../config/env.js";
import { AppError } from "../../utils/AppError.js";
import { sendResponse } from "../../utils/sendResponse.js";
import {
  initiateSslCommerzPayment,
  initiateStripeCheckout,
  listAdminPayments,
  listMyPayments,
  processSslCommerzNegativeCallback,
  processSslCommerzVerifiedCallback,
  processStripeWebhook,
  refundPaymentByAdmin,
} from "./payment.service.js";
import { listPaymentsQuerySchema } from "./payment.validation.js";
import type {
  InitiatePaymentInput,
  RefundPaymentInput,
  SslCommerzCallbackPayload,
} from "./payment.types.js";

function buildOrderRedirectUrl(
  status: "success" | "failed" | "cancelled",
  orderId?: string
): string {
  const clientBase = env.CLIENT_URL.replace(/\/$/, "");
  const query = new URLSearchParams({ gateway: "sslcommerz" });
  if (orderId) {
    query.set("orderId", orderId);
  }
  if (status === "success") {
    return `${clientBase}/payment/success?${query.toString()}`;
  }
  query.set("reason", status);
  return `${clientBase}/payment/failed?${query.toString()}`;
}

export const initiateSslCommerzHandler: RequestHandler = async (
  req,
  res,
  next
) => {
  try {
    if (!req.user) {
      throw new AppError(401, "Authentication required");
    }

    const { orderId } = req.body as InitiatePaymentInput;
    const result = await initiateSslCommerzPayment(req.user, orderId);

    sendResponse(
      res,
      201,
      "SSLCommerz payment initiated successfully",
      result
    );
  } catch (error) {
    next(error);
  }
};

export const sslCommerzSuccessHandler: RequestHandler = async (req, res) => {
  try {
    const result = await processSslCommerzVerifiedCallback(
      (req.body ?? {}) as SslCommerzCallbackPayload
    );

    const redirectStatus =
      result.outcome === "fulfilled" || result.outcome === "already_processed"
        ? "success"
        : "failed";
    res.redirect(
      303,
      buildOrderRedirectUrl(redirectStatus, result.payment.orderId)
    );
  } catch {
    res.redirect(303, buildOrderRedirectUrl("failed"));
  }
};

export const sslCommerzIpnHandler: RequestHandler = async (req, res, next) => {
  try {
    const result = await processSslCommerzVerifiedCallback(
      (req.body ?? {}) as SslCommerzCallbackPayload
    );

    sendResponse(
      res,
      200,
      result.alreadyProcessed
        ? "IPN already processed"
        : "IPN verified and order confirmed",
      result
    );
  } catch (error) {
    next(error);
  }
};

export const sslCommerzFailHandler: RequestHandler = async (req, res) => {
  try {
    const result = await processSslCommerzNegativeCallback(
      (req.body ?? {}) as SslCommerzCallbackPayload,
      "failed"
    );

    res.redirect(303, buildOrderRedirectUrl("failed", result.payment.orderId));
  } catch {
    res.redirect(303, buildOrderRedirectUrl("failed"));
  }
};

export const sslCommerzCancelHandler: RequestHandler = async (req, res) => {
  try {
    const result = await processSslCommerzNegativeCallback(
      (req.body ?? {}) as SslCommerzCallbackPayload,
      "cancelled"
    );

    res.redirect(
      303,
      buildOrderRedirectUrl("cancelled", result.payment.orderId)
    );
  } catch {
    res.redirect(303, buildOrderRedirectUrl("cancelled"));
  }
};

export const initiateStripeCheckoutHandler: RequestHandler = async (
  req,
  res,
  next
) => {
  try {
    if (!req.user) {
      throw new AppError(401, "Authentication required");
    }

    const { orderId } = req.body as InitiatePaymentInput;
    const result = await initiateStripeCheckout(req.user, orderId);

    sendResponse(
      res,
      201,
      "Stripe checkout session created successfully",
      result
    );
  } catch (error) {
    next(error);
  }
};

export const stripeWebhookHandler: RequestHandler = async (req, res, next) => {
  try {
    if (!Buffer.isBuffer(req.body)) {
      throw new AppError(400, "Raw webhook payload is required");
    }

    const signature = req.header("stripe-signature");
    const result = await processStripeWebhook(req.body, signature);

    sendResponse(res, 200, "Stripe webhook processed", result);
  } catch (error) {
    next(error);
  }
};

export const getMyPaymentsHandler: RequestHandler = async (req, res, next) => {
  try {
    if (!req.user) {
      throw new AppError(401, "Authentication required");
    }

    const query = listPaymentsQuerySchema.parse(req.query);
    const result = await listMyPayments(req.user.id, query);

    sendResponse(
      res,
      200,
      "Payments retrieved successfully",
      result.payments,
      result.meta
    );
  } catch (error) {
    next(error);
  }
};

export const getAdminPaymentsHandler: RequestHandler = async (
  req,
  res,
  next
) => {
  try {
    const query = listPaymentsQuerySchema.parse(req.query);
    const result = await listAdminPayments(query);

    sendResponse(
      res,
      200,
      "Admin payments retrieved successfully",
      result.payments,
      result.meta
    );
  } catch (error) {
    next(error);
  }
};

export const refundPaymentHandler: RequestHandler = async (req, res, next) => {
  try {
    const body = (req.body ?? {}) as RefundPaymentInput;
    const payment = await refundPaymentByAdmin(
      String(req.params.id),
      body.reason
    );

    sendResponse(res, 200, "Payment refunded successfully", payment);
  } catch (error) {
    next(error);
  }
};
