import { randomUUID } from "node:crypto";
import { Types } from "mongoose";
import type { AuthenticatedUser } from "../../types/express.js";
import { AppError } from "../../utils/AppError.js";
import { Order } from "../orders/order.model.js";
import { createNotificationSafe } from "../notifications/notification.service.js";
import { Payment, type IPayment } from "./payment.model.js";
import {
  createStripeCheckoutSession,
  initiateSslCommerzSession,
  verifySslCommerzTransaction,
  verifyStripeWebhookSignature,
} from "./payment.gateways.js";
import type {
  ListPaymentsQuery,
  PaginatedPaymentsResult,
  PaymentDTO,
  SslCommerzCallbackPayload,
} from "./payment.types.js";

const DEFAULT_CURRENCY = "BDT";

function toPaymentDTO(doc: IPayment & { _id: Types.ObjectId }): PaymentDTO {
  return {
    id: doc._id.toString(),
    orderId: doc.orderId.toString(),
    buyerId: doc.buyerId.toString(),
    transactionId: doc.transactionId,
    amount: doc.amount,
    currency: doc.currency,
    method: doc.method,
    status: doc.status,
    gatewaySessionId: doc.gatewaySessionId ?? null,
    gatewayTransactionId: doc.gatewayTransactionId ?? null,
    refundReason: doc.refundReason ?? null,
    verifiedAt: doc.verifiedAt ?? null,
    refundedAt: doc.refundedAt ?? null,
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
  };
}

function generateTransactionId(prefix: "SSL" | "STR"): string {
  return `AB-${prefix}-${randomUUID().replace(/-/g, "").slice(0, 16).toUpperCase()}`;
}

async function getPayableOrderForBuyer(orderId: string, buyerId: string) {
  if (!Types.ObjectId.isValid(orderId)) {
    throw new AppError(400, "Invalid order ID");
  }

  const order = await Order.findById(new Types.ObjectId(orderId)).lean();
  if (!order) {
    throw new AppError(404, "Order not found");
  }

  if (order.buyerId.toString() !== buyerId) {
    throw new AppError(403, "You can only pay for your own orders");
  }

  if (order.paymentStatus === "paid") {
    throw new AppError(409, "This order has already been paid");
  }

  if (order.status !== "pending") {
    throw new AppError(
      409,
      `Payments can only be initiated for pending orders (current status: ${order.status})`
    );
  }

  return order;
}

export async function markPaymentPaidAndConfirmOrder(params: {
  paymentId: Types.ObjectId;
  verifiedAmount: number;
  verifiedCurrency: string;
  gatewayTransactionId: string | null;
  gatewayResponse: Record<string, unknown>;
}): Promise<{ payment: PaymentDTO; alreadyProcessed: boolean }> {
  const existing = await Payment.findById(params.paymentId).lean();
  if (!existing) {
    throw new AppError(404, "Payment record not found");
  }

  if (existing.status === "paid" || existing.status === "refunded") {
    return { payment: toPaymentDTO(existing), alreadyProcessed: true };
  }

  const normalizedVerifiedCurrency = params.verifiedCurrency.trim().toUpperCase();
  const normalizedExpectedCurrency = existing.currency.trim().toUpperCase();

  if (normalizedVerifiedCurrency !== normalizedExpectedCurrency) {
    await Payment.updateOne(
      { _id: existing._id, status: "pending" },
      {
        $set: {
          status: "failed",
          gatewayResponse: {
            ...params.gatewayResponse,
            failureReason: "currency_mismatch",
            verifiedCurrency: normalizedVerifiedCurrency,
            expectedCurrency: normalizedExpectedCurrency,
          },
        },
      }
    );
    throw new AppError(
      400,
      "Verified payment currency does not match the order currency"
    );
  }

  if (Math.abs(params.verifiedAmount - existing.amount) > 0.01) {
    await Payment.updateOne(
      { _id: existing._id, status: "pending" },
      {
        $set: {
          status: "failed",
          gatewayResponse: {
            ...params.gatewayResponse,
            failureReason: "amount_mismatch",
            verifiedAmount: params.verifiedAmount,
            expectedAmount: existing.amount,
          },
        },
      }
    );
    throw new AppError(
      400,
      "Verified payment amount does not match the order amount"
    );
  }

  const verifiedAt = new Date();
  const updatedPayment = await Payment.findOneAndUpdate(
    { _id: existing._id, status: { $in: ["pending", "failed"] } },
    {
      $set: {
        status: "paid",
        gatewayTransactionId: params.gatewayTransactionId,
        gatewayResponse: params.gatewayResponse,
        verifiedAt,
      },
    },
    { returnDocument: "after" }
  ).lean();

  if (!updatedPayment) {
    const latest = await Payment.findById(existing._id).lean();
    if (!latest) {
      throw new AppError(404, "Payment record not found");
    }
    return { payment: toPaymentDTO(latest), alreadyProcessed: true };
  }

  const confirmedOrder = await Order.findOneAndUpdate(
    {
      _id: updatedPayment.orderId,
      status: "pending",
      paymentStatus: { $ne: "paid" },
    },
    {
      $set: {
        status: "confirmed",
        paymentStatus: "paid",
      },
    },
    { returnDocument: "after" }
  ).lean();

  // Only emit notifications on the first verified transition (never on duplicate callbacks).
  if (confirmedOrder) {
    await Promise.all([
      createNotificationSafe({
        userId: confirmedOrder.buyerId.toString(),
        type: "payment",
        title: "Payment successful",
        message: `Your payment of ${updatedPayment.amount} ${updatedPayment.currency} for "${confirmedOrder.listingSnapshot.title}" was verified and your order is confirmed.`,
        relatedId: confirmedOrder._id.toString(),
        relatedType: "order",
      }),
      createNotificationSafe({
        userId: confirmedOrder.sellerId.toString(),
        type: "order",
        title: "Order paid and confirmed",
        message: `Payment received for "${confirmedOrder.listingSnapshot.title}". The order is ready to ship.`,
        relatedId: confirmedOrder._id.toString(),
        relatedType: "order",
      }),
    ]);
  }

  return { payment: toPaymentDTO(updatedPayment), alreadyProcessed: false };
}

export async function markPaymentFailedOrCancelled(params: {
  paymentId: Types.ObjectId;
  targetStatus: "failed" | "cancelled";
  gatewayResponse: Record<string, unknown>;
}): Promise<{ payment: PaymentDTO; alreadyProcessed: boolean }> {
  const existing = await Payment.findById(params.paymentId).lean();
  if (!existing) {
    throw new AppError(404, "Payment record not found");
  }

  if (existing.status === "paid" || existing.status === "refunded") {
    return { payment: toPaymentDTO(existing), alreadyProcessed: true };
  }

  const updated = await Payment.findOneAndUpdate(
    { _id: existing._id, status: "pending" },
    {
      $set: {
        status: params.targetStatus,
        gatewayResponse: params.gatewayResponse,
      },
    },
    { returnDocument: "after" }
  ).lean();

  if (!updated) {
    const latest = await Payment.findById(existing._id).lean();
    if (!latest) {
      throw new AppError(404, "Payment record not found");
    }
    return { payment: toPaymentDTO(latest), alreadyProcessed: true };
  }

  await Order.updateOne(
    {
      _id: updated.orderId,
      status: "pending",
      paymentStatus: "unpaid",
    },
    { $set: { paymentStatus: "failed" } }
  );

  await createNotificationSafe({
    userId: updated.buyerId.toString(),
    type: "payment",
    title:
      params.targetStatus === "cancelled"
        ? "Payment cancelled"
        : "Payment failed",
    message:
      params.targetStatus === "cancelled"
        ? `Your payment attempt (${updated.transactionId}) was cancelled.`
        : `Your payment attempt (${updated.transactionId}) could not be completed.`,
    relatedId: updated.orderId.toString(),
    relatedType: "order",
  });

  return { payment: toPaymentDTO(updated), alreadyProcessed: false };
}

export async function initiateSslCommerzPayment(
  buyer: AuthenticatedUser,
  orderId: string
): Promise<{ payment: PaymentDTO; gatewayUrl: string }> {
  const order = await getPayableOrderForBuyer(orderId, buyer.id);
  const transactionId = generateTransactionId("SSL");

  const session = await initiateSslCommerzSession({
    transactionId,
    amount: order.amount,
    currency: DEFAULT_CURRENCY,
    productName: order.listingSnapshot.title,
    customerName: order.shippingAddress.fullName,
    customerEmail: buyer.email,
    customerPhone: order.shippingAddress.phone,
    customerAddress: order.shippingAddress.addressLine,
    customerCity: order.shippingAddress.city,
  });

  const payment = await Payment.create({
    orderId: order._id,
    buyerId: order.buyerId,
    transactionId,
    amount: order.amount,
    currency: DEFAULT_CURRENCY,
    method: "sslcommerz",
    status: "pending",
    gatewaySessionId: session.sessionKey,
    gatewayTransactionId: null,
    gatewayResponse: { initStatus: session.status },
  });

  return {
    payment: toPaymentDTO(payment),
    gatewayUrl: session.gatewayPageUrl,
  };
}

export async function processSslCommerzVerifiedCallback(
  payload: SslCommerzCallbackPayload
): Promise<{ payment: PaymentDTO; alreadyProcessed: boolean }> {
  const tranId = payload.tran_id?.trim();
  const valId = payload.val_id?.trim();

  if (!tranId || !valId) {
    throw new AppError(400, "Missing SSLCommerz transaction verification fields");
  }

  const payment = await Payment.findOne({
    transactionId: tranId,
    method: "sslcommerz",
  }).lean();

  if (!payment) {
    throw new AppError(404, "Payment transaction not found");
  }

  if (payment.status === "paid" || payment.status === "refunded") {
    return { payment: toPaymentDTO(payment), alreadyProcessed: true };
  }

  const verified = await verifySslCommerzTransaction(valId);

  if (verified.status !== "VALID" && verified.status !== "VALIDATED") {
    await markPaymentFailedOrCancelled({
      paymentId: payment._id,
      targetStatus: "failed",
      gatewayResponse: {
        status: verified.status,
        valId: verified.valId,
        tranId: verified.tranId,
      },
    });
    throw new AppError(400, "SSLCommerz payment validation failed");
  }

  if (verified.tranId !== payment.transactionId) {
    throw new AppError(400, "SSLCommerz transaction ID mismatch");
  }

  return markPaymentPaidAndConfirmOrder({
    paymentId: payment._id,
    verifiedAmount: verified.amount,
    verifiedCurrency: verified.currency,
    gatewayTransactionId: verified.bankTranId ?? verified.valId,
    gatewayResponse: {
      status: verified.status,
      valId: verified.valId,
      tranId: verified.tranId,
      bankTranId: verified.bankTranId,
      cardType: verified.cardType,
      currency: verified.currency,
      amount: verified.amount,
    },
  });
}

export async function processSslCommerzNegativeCallback(
  payload: SslCommerzCallbackPayload,
  targetStatus: "failed" | "cancelled"
): Promise<{ payment: PaymentDTO; alreadyProcessed: boolean }> {
  const tranId = payload.tran_id?.trim();
  if (!tranId) {
    throw new AppError(400, "Missing SSLCommerz transaction ID");
  }

  const payment = await Payment.findOne({
    transactionId: tranId,
    method: "sslcommerz",
  }).lean();

  if (!payment) {
    throw new AppError(404, "Payment transaction not found");
  }

  return markPaymentFailedOrCancelled({
    paymentId: payment._id,
    targetStatus,
    gatewayResponse: {
      callbackStatus: payload.status ?? targetStatus,
      tranId,
    },
  });
}

export async function initiateStripeCheckout(
  buyer: AuthenticatedUser,
  orderId: string
): Promise<{ payment: PaymentDTO; checkoutUrl: string }> {
  const order = await getPayableOrderForBuyer(orderId, buyer.id);
  const transactionId = generateTransactionId("STR");

  const session = await createStripeCheckoutSession({
    transactionId,
    orderId: order._id.toString(),
    productName: order.listingSnapshot.title,
    amount: order.amount,
    currency: DEFAULT_CURRENCY,
    customerEmail: buyer.email,
  });

  const payment = await Payment.create({
    orderId: order._id,
    buyerId: order.buyerId,
    transactionId,
    amount: order.amount,
    currency: DEFAULT_CURRENCY,
    method: "stripe",
    status: "pending",
    gatewaySessionId: session.sessionId,
    gatewayTransactionId: null,
    gatewayResponse: { checkoutSessionId: session.sessionId },
  });

  return {
    payment: toPaymentDTO(payment),
    checkoutUrl: session.checkoutUrl,
  };
}

interface StripeWebhookEvent {
  id: string;
  type: string;
  data: {
    object: {
      id?: string;
      payment_intent?: string;
      payment_status?: string;
      amount_total?: number;
      currency?: string;
      metadata?: Record<string, string>;
    };
  };
}

export async function processStripeWebhook(
  rawBody: Buffer,
  signatureHeader: string | undefined
): Promise<{ received: true; eventType: string; handled: boolean }> {
  const isValid = verifyStripeWebhookSignature(rawBody, signatureHeader);
  if (!isValid) {
    throw new AppError(400, "Invalid Stripe webhook signature");
  }

  let event: StripeWebhookEvent;
  try {
    event = JSON.parse(rawBody.toString("utf8")) as StripeWebhookEvent;
  } catch {
    throw new AppError(400, "Invalid Stripe webhook JSON payload");
  }

  const obj = event.data?.object;
  const transactionId = obj?.metadata?.transactionId;

  if (
    event.type === "checkout.session.completed" ||
    event.type === "checkout.session.async_payment_succeeded"
  ) {
    if (!transactionId) {
      return { received: true, eventType: event.type, handled: false };
    }

    const payment = await Payment.findOne({
      transactionId,
      method: "stripe",
    }).lean();
    if (!payment) {
      return { received: true, eventType: event.type, handled: false };
    }

    if (obj.payment_status !== "paid") {
      return { received: true, eventType: event.type, handled: false };
    }

    const verifiedAmount =
      typeof obj.amount_total === "number" ? obj.amount_total / 100 : 0;

    await markPaymentPaidAndConfirmOrder({
      paymentId: payment._id,
      verifiedAmount,
      verifiedCurrency: obj.currency ?? "",
      gatewayTransactionId: obj.payment_intent ?? obj.id ?? null,
      gatewayResponse: {
        eventId: event.id,
        eventType: event.type,
        sessionId: obj.id ?? null,
        paymentIntent: obj.payment_intent ?? null,
        paymentStatus: obj.payment_status,
        currency: obj.currency ?? null,
      },
    });

    return { received: true, eventType: event.type, handled: true };
  }

  if (
    event.type === "checkout.session.async_payment_failed" ||
    event.type === "checkout.session.expired"
  ) {
    if (!transactionId) {
      return { received: true, eventType: event.type, handled: false };
    }

    const payment = await Payment.findOne({
      transactionId,
      method: "stripe",
    }).lean();
    if (!payment) {
      return { received: true, eventType: event.type, handled: false };
    }

    await markPaymentFailedOrCancelled({
      paymentId: payment._id,
      targetStatus:
        event.type === "checkout.session.expired" ? "cancelled" : "failed",
      gatewayResponse: {
        eventId: event.id,
        eventType: event.type,
        sessionId: obj.id ?? null,
      },
    });

    return { received: true, eventType: event.type, handled: true };
  }

  if (event.type === "charge.refunded") {
    const payment = await Payment.findOne({
      method: "stripe",
      $or: [
        ...(transactionId ? [{ transactionId }] : []),
        ...(obj?.payment_intent
          ? [{ gatewayTransactionId: obj.payment_intent }]
          : []),
      ],
    }).lean();

    if (!payment || payment.status !== "paid") {
      return { received: true, eventType: event.type, handled: false };
    }

    await refundPaymentRecord(payment._id, "Refunded via Stripe webhook", {
      eventId: event.id,
      eventType: event.type,
    });

    return { received: true, eventType: event.type, handled: true };
  }

  return { received: true, eventType: event.type, handled: false };
}

async function refundPaymentRecord(
  paymentId: Types.ObjectId,
  reason: string | null,
  extraResponse: Record<string, unknown> = {}
): Promise<PaymentDTO> {
  const refundedAt = new Date();
  const updated = await Payment.findOneAndUpdate(
    { _id: paymentId, status: "paid" },
    {
      $set: {
        status: "refunded",
        refundReason: reason,
        refundedAt,
        gatewayResponse: {
          refunded: true,
          ...extraResponse,
        },
      },
    },
    { returnDocument: "after" }
  ).lean();

  if (!updated) {
    throw new AppError(409, "Only paid payments can be refunded");
  }

  await Order.updateOne(
    { _id: updated.orderId, paymentStatus: "paid" },
    {
      $set: {
        status: "refunded",
        paymentStatus: "refunded",
      },
    }
  );

  return toPaymentDTO(updated);
}

export async function refundPaymentByAdmin(
  paymentId: string,
  reason?: string
): Promise<PaymentDTO> {
  if (!Types.ObjectId.isValid(paymentId)) {
    throw new AppError(400, "Invalid payment ID");
  }

  const existing = await Payment.findById(new Types.ObjectId(paymentId)).lean();
  if (!existing) {
    throw new AppError(404, "Payment record not found");
  }

  if (existing.status !== "paid") {
    throw new AppError(
      409,
      `Only paid payments can be refunded (current status: ${existing.status})`
    );
  }

  return refundPaymentRecord(existing._id, reason ?? null, {
    refundedByAdmin: true,
  });
}

async function listPaymentsWithFilter(
  filter: Record<string, unknown>,
  query: ListPaymentsQuery
): Promise<PaginatedPaymentsResult> {
  if (query.status) {
    filter.status = query.status;
  }
  if (query.method) {
    filter.method = query.method;
  }

  const skip = (query.page - 1) * query.limit;

  const [docs, total] = await Promise.all([
    Payment.find(filter)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(query.limit)
      .lean(),
    Payment.countDocuments(filter),
  ]);

  return {
    payments: docs.map((doc) => toPaymentDTO(doc)),
    meta: {
      page: query.page,
      limit: query.limit,
      total,
      totalPages: total === 0 ? 0 : Math.ceil(total / query.limit),
    },
  };
}

export async function listMyPayments(
  buyerId: string,
  query: ListPaymentsQuery
): Promise<PaginatedPaymentsResult> {
  return listPaymentsWithFilter(
    { buyerId: new Types.ObjectId(buyerId) },
    query
  );
}

export async function listAdminPayments(
  query: ListPaymentsQuery
): Promise<PaginatedPaymentsResult> {
  return listPaymentsWithFilter({}, query);
}
