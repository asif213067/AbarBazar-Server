import { randomUUID } from "node:crypto";
import { Types } from "mongoose";
import { getDb } from "../../config/db.js";
import { USER_COLLECTION } from "../../constants/user.js";
import type { AuthenticatedUser } from "../../types/express.js";
import { AppError } from "../../utils/AppError.js";
import { Notification } from "../notifications/notification.model.js";
import { createNotificationSafe } from "../notifications/notification.service.js";
import { Order, type IOrder } from "../orders/order.model.js";
import {
  Payment,
  type IPayment,
  type PaymentMethod,
} from "./payment.model.js";
import {
  createStripeCheckoutSession,
  expireStripeCheckoutSession,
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
const PAYMENT_ATTEMPT_TTL_MS = 30 * 60 * 1000;
const PENDING_INITIALIZATION_GRACE_MS = 2 * 60 * 1000;
const PROCESSING_LEASE_MS = 2 * 60 * 1000;
const MAX_PAYMENT_ATTEMPT_LOOPS = 5;
const MANUAL_REVIEW_NOTIFICATION_RELATED_TYPE = "payment_manual_review";

type PaymentDoc = IPayment & { _id: Types.ObjectId };
type OrderDoc = IOrder & { _id: Types.ObjectId };

export type PaymentCallbackOutcome =
  | "fulfilled"
  | "already_processed"
  | "manual_review"
  | "in_progress"
  | "failed"
  | "cancelled";

export interface PaymentCallbackResult {
  payment: PaymentDTO;
  alreadyProcessed: boolean;
  outcome: PaymentCallbackOutcome;
}

function toPaymentDTO(doc: PaymentDoc): PaymentDTO {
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
    requiresManualReview: doc.requiresManualReview ?? false,
    manualReviewReason: doc.manualReviewReason ?? null,
    manualReviewRecordedAt: doc.manualReviewRecordedAt ?? null,
    manualReviewNotifiedAt: doc.manualReviewNotifiedAt ?? null,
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

function isDuplicateKeyError(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code?: unknown }).code === 11000
  );
}

function mergeGatewayResponse(
  existing: Record<string, unknown> | null,
  patch: Record<string, unknown>
): Record<string, unknown> {
  return { ...(existing ?? {}), ...patch };
}

function isOrderPaidForFulfillment(order: OrderDoc): boolean {
  return (
    order.paymentStatus === "paid" &&
    (order.status === "confirmed" ||
      order.status === "shipped" ||
      order.status === "delivered")
  );
}

async function tryConfirmOrder(orderId: Types.ObjectId): Promise<OrderDoc | null> {
  return (await Order.findOneAndUpdate(
    {
      _id: orderId,
      status: "pending",
      paymentStatus: { $in: ["unpaid", "failed"] },
    },
    {
      $set: {
        status: "confirmed",
        paymentStatus: "paid",
      },
    },
    { returnDocument: "after" }
  ).lean()) as OrderDoc | null;
}

export async function notifyAdminsForManualReview(
  paymentId: Types.ObjectId
): Promise<void> {
  try {
    const payment = (await Payment.findById(paymentId).lean()) as PaymentDoc | null;
    if (!payment || !payment.requiresManualReview || payment.manualReviewNotifiedAt) {
      return;
    }

    const admins = await getDb()
      .collection(USER_COLLECTION)
      .find(
        { role: "admin", isBanned: { $ne: true } },
        { projection: { _id: 1 } }
      )
      .toArray();
    if (admins.length === 0) {
      return;
    }

    const existing = await Notification.find({
      relatedId: payment._id,
      relatedType: MANUAL_REVIEW_NOTIFICATION_RELATED_TYPE,
    })
      .select({ userId: 1 })
      .lean();
    const alreadyNotified = new Set(
      existing.map((item) => item.userId.toString())
    );
    const reason = payment.manualReviewReason ?? "capture_not_applied";
    const title = "Payment requires manual review";
    const message =
      `Payment ${payment.transactionId} (${payment.amount} ${payment.currency}) ` +
      `reported a verified capture but was not applied to order ` +
      `${payment.orderId.toString()}. Reason: ${reason}. ` +
      `No automatic refund was issued. Review this payment in the gateway dashboard.`;

    let allNotified = true;
    for (const admin of admins) {
      const adminId = String(admin._id);
      if (alreadyNotified.has(adminId)) {
        continue;
      }

      try {
        await Notification.create({
          userId: admin._id,
          type: "payment",
          title,
          message: message.slice(0, 500),
          relatedId: payment._id,
          relatedType: MANUAL_REVIEW_NOTIFICATION_RELATED_TYPE,
          isRead: false,
          readAt: null,
        });
      } catch (error) {
        allNotified = false;
        console.error("Failed to create manual-review admin notification:", error);
      }
    }

    if (allNotified) {
      await Payment.updateOne(
        {
          _id: payment._id,
          requiresManualReview: true,
          manualReviewNotifiedAt: null,
        },
        { $set: { manualReviewNotifiedAt: new Date() } }
      );
    }
  } catch (error) {
    console.error("Failed to notify admins for manual review:", error);
  }
}

async function flagPaymentForManualReview(params: {
  existing: PaymentDoc;
  filter: Record<string, unknown>;
  reason: string;
  gatewayTransactionId?: string | null;
  gatewayResponse?: Record<string, unknown>;
}): Promise<{ record: PaymentDoc; transitioned: boolean }> {
  const now = new Date();
  const set: Record<string, unknown> = {
    status: "failed",
    processingAt: null,
    requiresManualReview: true,
    manualReviewReason: params.reason,
    manualReviewRecordedAt: now,
    manualReviewNotifiedAt: null,
    gatewayResponse: mergeGatewayResponse(params.existing.gatewayResponse, {
      ...(params.gatewayResponse ?? {}),
      manualReview: {
        reason: params.reason,
        recordedAt: now.toISOString(),
      },
    }),
  };
  if (params.gatewayTransactionId !== undefined) {
    set.gatewayTransactionId = params.gatewayTransactionId;
  }

  const updated = (await Payment.findOneAndUpdate(
    {
      _id: params.existing._id,
      requiresManualReview: { $ne: true },
      ...params.filter,
    },
    { $set: set },
    { returnDocument: "after" }
  ).lean()) as PaymentDoc | null;

  if (updated) {
    await notifyAdminsForManualReview(updated._id);
    return { record: updated, transitioned: true };
  }

  const latest = (await Payment.findById(params.existing._id).lean()) as
    | PaymentDoc
    | null;
  if (!latest) {
    throw new AppError(404, "Payment record not found");
  }
  if (latest.requiresManualReview) {
    await notifyAdminsForManualReview(latest._id);
  }
  return { record: latest, transitioned: false };
}

function manualReviewResult(
  record: PaymentDoc,
  transitioned: boolean
): PaymentCallbackResult {
  if (record.requiresManualReview) {
    return {
      payment: toPaymentDTO(record),
      alreadyProcessed: !transitioned,
      outcome: "manual_review",
    };
  }
  if (record.status === "paid" || record.status === "refunded") {
    return {
      payment: toPaymentDTO(record),
      alreadyProcessed: true,
      outcome: "already_processed",
    };
  }
  return {
    payment: toPaymentDTO(record),
    alreadyProcessed: false,
    outcome: record.status === "pending" ? "in_progress" : "already_processed",
  };
}

async function getPayableOrderForBuyer(buyer: AuthenticatedUser, orderId: string) {
  if (buyer.role === "admin") {
    throw new AppError(
      403,
      "Administrators cannot purchase listings or initiate checkout"
    );
  }

  const isEligibleBuyer =
    buyer.role === "user" ||
    (buyer.role === "seller" && buyer.sellerStatus === "approved");

  if (!isEligibleBuyer) {
    throw new AppError(
      403,
      "Only buyers and approved sellers can purchase listings"
    );
  }

  if (!Types.ObjectId.isValid(orderId)) {
    throw new AppError(400, "Invalid order ID");
  }

  const order = await Order.findById(new Types.ObjectId(orderId)).lean();
  if (!order) {
    throw new AppError(404, "Order not found");
  }

  if (order.buyerId.toString() !== buyer.id) {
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
}): Promise<PaymentCallbackResult> {
  const existing = (await Payment.findById(params.paymentId).lean()) as
    | PaymentDoc
    | null;
  if (!existing) {
    throw new AppError(404, "Payment record not found");
  }

  if (existing.status === "paid" || existing.status === "refunded") {
    return {
      payment: toPaymentDTO(existing),
      alreadyProcessed: true,
      outcome: "already_processed",
    };
  }

  if (existing.requiresManualReview) {
    await notifyAdminsForManualReview(existing._id);
    return {
      payment: toPaymentDTO(existing),
      alreadyProcessed: true,
      outcome: "manual_review",
    };
  }

  const normalizedVerifiedCurrency = params.verifiedCurrency.trim().toUpperCase();
  const normalizedExpectedCurrency = existing.currency.trim().toUpperCase();

  if (normalizedVerifiedCurrency !== normalizedExpectedCurrency) {
    await flagPaymentForManualReview({
      existing,
      filter: { status: { $in: ["pending", "failed", "cancelled"] } },
      reason: "currency_mismatch",
      gatewayTransactionId: params.gatewayTransactionId,
      gatewayResponse: {
        ...params.gatewayResponse,
        failureReason: "currency_mismatch",
        verifiedCurrency: normalizedVerifiedCurrency,
        expectedCurrency: normalizedExpectedCurrency,
      },
    });
    throw new AppError(
      400,
      "Verified payment currency does not match the order currency"
    );
  }

  if (Math.abs(params.verifiedAmount - existing.amount) > 0.01) {
    await flagPaymentForManualReview({
      existing,
      filter: { status: { $in: ["pending", "failed", "cancelled"] } },
      reason: "amount_mismatch",
      gatewayTransactionId: params.gatewayTransactionId,
      gatewayResponse: {
        ...params.gatewayResponse,
        failureReason: "amount_mismatch",
        verifiedAmount: params.verifiedAmount,
        expectedAmount: existing.amount,
      },
    });
    throw new AppError(
      400,
      "Verified payment amount does not match the order amount"
    );
  }

  // Acquire an atomic processing lease so concurrent callbacks cannot race.
  const now = new Date();
  const staleLeaseBefore = new Date(now.getTime() - PROCESSING_LEASE_MS);
  const leased = (await Payment.findOneAndUpdate(
    {
      _id: existing._id,
      status: { $in: ["pending", "failed", "cancelled"] },
      requiresManualReview: { $ne: true },
      $or: [
        { processingAt: null },
        { processingAt: { $exists: false } },
        { processingAt: { $lt: staleLeaseBefore } },
      ],
    },
    { $set: { processingAt: now } },
    { returnDocument: "after" }
  ).lean()) as PaymentDoc | null;

  if (!leased) {
    const latest = (await Payment.findById(existing._id).lean()) as
      | PaymentDoc
      | null;
    if (!latest) {
      throw new AppError(404, "Payment record not found");
    }
    return manualReviewResult(latest, false);
  }

  const verifiedAt = new Date();
  const order = (await Order.findById(leased.orderId).lean()) as OrderDoc | null;

  if (!order) {
    const flagged = await flagPaymentForManualReview({
      existing: leased,
      filter: { processingAt: now },
      reason: "order_not_found",
      gatewayTransactionId: params.gatewayTransactionId,
      gatewayResponse: params.gatewayResponse,
    });
    return manualReviewResult(flagged.record, flagged.transitioned);
  }

  // Helper to repair this payment to paid when the order is already confirmed
  // by this payment (crash recovery between order confirm and payment update).
  const repairPaymentToPaid = async (): Promise<PaymentCallbackResult> => {
    try {
      const repaired = (await Payment.findOneAndUpdate(
        {
          _id: leased._id,
          status: { $in: ["pending", "failed", "cancelled"] },
          requiresManualReview: { $ne: true },
        },
        {
          $set: {
            status: "paid",
            gatewayTransactionId: params.gatewayTransactionId,
            gatewayResponse: mergeGatewayResponse(leased.gatewayResponse, {
              ...params.gatewayResponse,
              recoveredAfterOrderConfirm: true,
            }),
            verifiedAt,
            processingAt: null,
          },
        },
        { returnDocument: "after" }
      ).lean()) as PaymentDoc | null;

      if (!repaired) {
        const latest = (await Payment.findById(leased._id).lean()) as
          | PaymentDoc
          | null;
        if (!latest) {
          throw new AppError(404, "Payment record not found");
        }
        return manualReviewResult(latest, false);
      }

      return {
        payment: toPaymentDTO(repaired),
        alreadyProcessed: true,
        outcome: "already_processed",
      };
    } catch (error) {
      if (isDuplicateKeyError(error)) {
        const flagged = await flagPaymentForManualReview({
          existing: leased,
          filter: { status: { $in: ["pending", "failed", "cancelled"] } },
          reason: "order_already_paid_by_another_payment",
          gatewayTransactionId: params.gatewayTransactionId,
          gatewayResponse: params.gatewayResponse,
        });
        return manualReviewResult(flagged.record, flagged.transitioned);
      }
      throw error;
    }
  };

  if (isOrderPaidForFulfillment(order)) {
    const otherPaid = await Payment.findOne({
      orderId: order._id,
      _id: { $ne: leased._id },
      status: { $in: ["paid", "refunded"] },
    })
      .select({ _id: 1 })
      .lean();

    if (!otherPaid) {
      // Safeguard 2: Order was confirmed before server crashed prior to updating
      // this payment record. Repair idempotently without fulfilling/notifying twice.
      return repairPaymentToPaid();
    }

    const flagged = await flagPaymentForManualReview({
      existing: leased,
      filter: { processingAt: now },
      reason: "order_already_paid_by_another_payment",
      gatewayTransactionId: params.gatewayTransactionId,
      gatewayResponse: params.gatewayResponse,
    });
    return manualReviewResult(flagged.record, flagged.transitioned);
  }

  if (order.status !== "pending") {
    const flagged = await flagPaymentForManualReview({
      existing: leased,
      filter: { processingAt: now },
      reason: `order_not_payable_${order.status}`,
      gatewayTransactionId: params.gatewayTransactionId,
      gatewayResponse: params.gatewayResponse,
    });
    return manualReviewResult(flagged.record, flagged.transitioned);
  }

  // If this attempt was locally cancelled/failed, verify no other active payment
  // already owns the order before confirming.
  if (leased.status !== "pending") {
    const otherActive = await Payment.findOne({
      orderId: order._id,
      _id: { $ne: leased._id },
      status: { $in: ["pending", "paid"] },
    })
      .select({ _id: 1 })
      .lean();

    if (otherActive) {
      const flagged = await flagPaymentForManualReview({
        existing: leased,
        filter: { processingAt: now },
        reason: "stale_session_paid_while_another_attempt_active",
        gatewayTransactionId: params.gatewayTransactionId,
        gatewayResponse: params.gatewayResponse,
      });
      return manualReviewResult(flagged.record, flagged.transitioned);
    }
  }

  // Confirm order FIRST so a crash before updating Payment is safely recoverable
  // on callback retry without fulfilling the order twice.
  const confirmedOrder = await tryConfirmOrder(leased.orderId);

  if (!confirmedOrder) {
    const latestOrder = (await Order.findById(leased.orderId).lean()) as
      | OrderDoc
      | null;
    if (latestOrder && isOrderPaidForFulfillment(latestOrder)) {
      const otherPaid = await Payment.findOne({
        orderId: latestOrder._id,
        _id: { $ne: leased._id },
        status: { $in: ["paid", "refunded"] },
      })
        .select({ _id: 1 })
        .lean();

      if (!otherPaid) {
        return repairPaymentToPaid();
      }

      const flagged = await flagPaymentForManualReview({
        existing: leased,
        filter: { processingAt: now },
        reason: "order_already_paid_by_another_payment",
        gatewayTransactionId: params.gatewayTransactionId,
        gatewayResponse: params.gatewayResponse,
      });
      return manualReviewResult(flagged.record, flagged.transitioned);
    }

    const flagged = await flagPaymentForManualReview({
      existing: leased,
      filter: { processingAt: now },
      reason: latestOrder
        ? `order_not_payable_${latestOrder.status}`
        : "order_not_found",
      gatewayTransactionId: params.gatewayTransactionId,
      gatewayResponse: params.gatewayResponse,
    });
    return manualReviewResult(flagged.record, flagged.transitioned);
  }

  let updatedPayment: PaymentDoc | null = null;
  try {
    updatedPayment = (await Payment.findOneAndUpdate(
      {
        _id: leased._id,
        status: { $in: ["pending", "failed", "cancelled"] },
        requiresManualReview: { $ne: true },
      },
      {
        $set: {
          status: "paid",
          gatewayTransactionId: params.gatewayTransactionId,
          gatewayResponse: mergeGatewayResponse(
            leased.gatewayResponse,
            params.gatewayResponse
          ),
          verifiedAt,
          processingAt: null,
        },
      },
      { returnDocument: "after" }
    ).lean()) as PaymentDoc | null;
  } catch (error) {
    if (isDuplicateKeyError(error)) {
      const flagged = await flagPaymentForManualReview({
        existing: leased,
        filter: { processingAt: now },
        reason: "order_already_paid_by_another_payment",
        gatewayTransactionId: params.gatewayTransactionId,
        gatewayResponse: params.gatewayResponse,
      });
      return manualReviewResult(flagged.record, flagged.transitioned);
    }
    throw error;
  }

  if (!updatedPayment) {
    const latest = (await Payment.findById(leased._id).lean()) as
      | PaymentDoc
      | null;
    if (!latest) {
      throw new AppError(404, "Payment record not found");
    }
    return manualReviewResult(latest, false);
  }

  // Only emit notifications on the first verified transition.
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

  return {
    payment: toPaymentDTO(updatedPayment),
    alreadyProcessed: false,
    outcome: "fulfilled",
  };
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

  if (existing.requiresManualReview) {
    return { payment: toPaymentDTO(existing), alreadyProcessed: true };
  }

  const updated = await Payment.findOneAndUpdate(
    {
      _id: existing._id,
      status: "pending",
      requiresManualReview: { $ne: true },
    },
    {
      $set: {
        status: params.targetStatus,
        processingAt: null,
        gatewayResponse: mergeGatewayResponse(
          existing.gatewayResponse,
          params.gatewayResponse
        ),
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

async function reserveOrReuseActivePayment(params: {
  buyer: AuthenticatedUser;
  orderId: string;
  method: PaymentMethod;
}): Promise<
  | { kind: "reuse"; payment: PaymentDoc; redirectUrl: string }
  | { kind: "reserved"; payment: PaymentDoc; order: OrderDoc }
> {
  const { buyer, orderId, method } = params;
  const order = (await getPayableOrderForBuyer(buyer, orderId)) as OrderDoc;

  // Never allow automatic retry when any attempt on this order is flagged for manual review.
  const manualReviewPayment = await Payment.findOne({
    orderId: order._id,
    requiresManualReview: true,
  })
    .select({ _id: 1 })
    .lean();

  if (manualReviewPayment) {
    throw new AppError(
      409,
      "A previous payment attempt requires manual review and cannot be retried automatically"
    );
  }

  for (let attempt = 0; attempt < MAX_PAYMENT_ATTEMPT_LOOPS; attempt += 1) {
    const active = (await Payment.findOne({
      orderId: order._id,
      status: { $in: ["pending", "paid"] },
    }).lean()) as PaymentDoc | null;

    if (active) {
      if (active.status === "paid") {
        throw new AppError(409, "This order has already been paid");
      }

      if (active.requiresManualReview) {
        throw new AppError(
          409,
          "A previous payment attempt requires manual review"
        );
      }

      const nowMs = Date.now();
      const expiresAtMs = active.gatewaySessionExpiresAt?.getTime() ?? null;

      if (active.gatewayRedirectUrl) {
        // Active, non-expired hosted session exists.
        if (expiresAtMs !== null && expiresAtMs > nowMs) {
          if (active.method === method) {
            return {
              kind: "reuse",
              payment: active,
              redirectUrl: active.gatewayRedirectUrl,
            };
          }
          throw new AppError(
            409,
            `An active ${active.method} payment session is already in progress for this order. Complete, cancel, or wait for it to expire before switching gateways.`
          );
        }

        // Session is stale (expired by application TTL).
        // For Stripe, explicitly expire the hosted session first.
        if (active.method === "stripe" && active.gatewaySessionId) {
          const expireOutcome = await expireStripeCheckoutSession(
            active.gatewaySessionId
          );
          if (expireOutcome.status === "completed") {
            throw new AppError(
              409,
              "Your previous Stripe checkout session is already completed and awaiting verification."
            );
          }
        }

        // SSLCommerz limitation: no session invalidation API exists.
        // Application TTL only marks the local attempt cancelled; any late
        // payment on the old hosted session is handled by callback checks and
        // flagged for manual review rather than double-fulfilling.
        const expiryReason =
          active.method === "sslcommerz"
            ? "application_ttl_elapsed_hosted_session_not_invalidated"
            : "stripe_session_expired";

        await Payment.updateOne(
          {
            _id: active._id,
            status: "pending",
            processingAt: null,
            requiresManualReview: { $ne: true },
          },
          {
            $set: {
              status: "cancelled",
              gatewayResponse: mergeGatewayResponse(active.gatewayResponse, {
                expiryReason,
                expiredAt: new Date().toISOString(),
              }),
            },
          }
        );

        continue;
      }

      // Active row exists without a redirect URL (still initializing).
      const ageMs = nowMs - active.createdAt.getTime();
      if (ageMs < PENDING_INITIALIZATION_GRACE_MS) {
        throw new AppError(
          409,
          "A payment attempt for this order is currently being initialized. Please try again in a moment."
        );
      }

      // Stale initialization attempt (e.g., server crashed before saving URL).
      await Payment.updateOne(
        {
          _id: active._id,
          status: "pending",
          gatewayRedirectUrl: null,
          processingAt: null,
          requiresManualReview: { $ne: true },
        },
        {
          $set: {
            status: "failed",
            gatewayResponse: mergeGatewayResponse(active.gatewayResponse, {
              failureReason: "stale_initialization",
              expiredAt: new Date().toISOString(),
            }),
          },
        }
      );

      continue;
    }

    // Reserve the unique active slot BEFORE calling the external gateway API.
    const prefix = method === "sslcommerz" ? "SSL" : "STR";
    const expiresAt = new Date(Date.now() + PAYMENT_ATTEMPT_TTL_MS);

    try {
      const reserved = (await Payment.create({
        orderId: order._id,
        buyerId: order.buyerId,
        transactionId: generateTransactionId(prefix),
        amount: order.amount,
        currency: DEFAULT_CURRENCY,
        method,
        status: "pending",
        gatewaySessionId: null,
        gatewayRedirectUrl: null,
        gatewaySessionExpiresAt: expiresAt,
        gatewayTransactionId: null,
        gatewayResponse: { initStatus: "initializing" },
        processingAt: null,
      })) as PaymentDoc;

      return { kind: "reserved", payment: reserved, order };
    } catch (error) {
      if (isDuplicateKeyError(error)) {
        // Another concurrent request won the partial unique index slot.
        continue;
      }
      throw error;
    }
  }

  throw new AppError(
    409,
    "Unable to reserve a payment attempt for this order due to concurrent requests. Please try again."
  );
}

export async function initiateSslCommerzPayment(
  buyer: AuthenticatedUser,
  orderId: string
): Promise<{ payment: PaymentDTO; gatewayUrl: string }> {
  const reservation = await reserveOrReuseActivePayment({
    buyer,
    orderId,
    method: "sslcommerz",
  });

  if (reservation.kind === "reuse") {
    return {
      payment: toPaymentDTO(reservation.payment),
      gatewayUrl: reservation.redirectUrl,
    };
  }

  const { payment: reserved, order } = reservation;
  let session: Awaited<ReturnType<typeof initiateSslCommerzSession>>;
  try {
    session = await initiateSslCommerzSession({
      transactionId: reserved.transactionId,
      amount: order.amount,
      currency: DEFAULT_CURRENCY,
      productName: order.listingSnapshot.title,
      customerName: order.shippingAddress.fullName,
      customerEmail: buyer.email,
      customerPhone: order.shippingAddress.phone,
      customerAddress: order.shippingAddress.addressLine,
      customerCity: order.shippingAddress.city,
    });
  } catch (error) {
    await Payment.updateOne(
      { _id: reserved._id, status: "pending", gatewayRedirectUrl: null },
      {
        $set: {
          status: "failed",
          gatewayResponse: mergeGatewayResponse(reserved.gatewayResponse, {
            failureReason: "gateway_init_failed",
          }),
        },
      }
    );
    throw error;
  }

  const updated = (await Payment.findOneAndUpdate(
    { _id: reserved._id, status: "pending" },
    {
      $set: {
        gatewaySessionId: session.sessionKey,
        gatewayRedirectUrl: session.gatewayPageUrl,
        gatewayResponse: mergeGatewayResponse(reserved.gatewayResponse, {
          initStatus: session.status,
          hostedSessionInvalidationSupported: false,
        }),
      },
    },
    { returnDocument: "after" }
  ).lean()) as PaymentDoc | null;

  const finalPayment = updated ?? reserved;
  return {
    payment: toPaymentDTO(finalPayment),
    gatewayUrl: session.gatewayPageUrl,
  };
}

export async function processSslCommerzVerifiedCallback(
  payload: SslCommerzCallbackPayload
): Promise<PaymentCallbackResult> {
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
    return {
      payment: toPaymentDTO(payment as PaymentDoc),
      alreadyProcessed: true,
      outcome: "already_processed",
    };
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
  const reservation = await reserveOrReuseActivePayment({
    buyer,
    orderId,
    method: "stripe",
  });

  if (reservation.kind === "reuse") {
    return {
      payment: toPaymentDTO(reservation.payment),
      checkoutUrl: reservation.redirectUrl,
    };
  }

  const { payment: reserved, order } = reservation;
  const expiresAt =
    reserved.gatewaySessionExpiresAt ??
    new Date(Date.now() + PAYMENT_ATTEMPT_TTL_MS);

  let session: Awaited<ReturnType<typeof createStripeCheckoutSession>>;
  try {
    session = await createStripeCheckoutSession({
      transactionId: reserved.transactionId,
      orderId: order._id.toString(),
      productName: order.listingSnapshot.title,
      amount: order.amount,
      currency: DEFAULT_CURRENCY,
      customerEmail: buyer.email,
      expiresAt,
    });
  } catch (error) {
    await Payment.updateOne(
      { _id: reserved._id, status: "pending", gatewayRedirectUrl: null },
      {
        $set: {
          status: "failed",
          gatewayResponse: mergeGatewayResponse(reserved.gatewayResponse, {
            failureReason: "gateway_init_failed",
          }),
        },
      }
    );
    throw error;
  }

  const updated = (await Payment.findOneAndUpdate(
    { _id: reserved._id, status: "pending" },
    {
      $set: {
        gatewaySessionId: session.sessionId,
        gatewayRedirectUrl: session.checkoutUrl,
        gatewaySessionExpiresAt: session.expiresAt,
        gatewayResponse: mergeGatewayResponse(reserved.gatewayResponse, {
          checkoutSessionId: session.sessionId,
        }),
      },
    },
    { returnDocument: "after" }
  ).lean()) as PaymentDoc | null;

  const finalPayment = updated ?? reserved;
  return {
    payment: toPaymentDTO(finalPayment),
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

function escapePaymentRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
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
  if (query.requiresManualReview !== undefined) {
    filter.requiresManualReview = query.requiresManualReview;
  }

  const trimmedSearch = query.search?.trim();
  if (trimmedSearch) {
    const regex = new RegExp(escapePaymentRegex(trimmedSearch), "i");
    const orConditions: Array<Record<string, unknown>> = [
      { transactionId: regex },
      { gatewayTransactionId: regex },
    ];
    if (Types.ObjectId.isValid(trimmedSearch)) {
      const objectId = new Types.ObjectId(trimmedSearch);
      orConditions.push({ _id: objectId }, { orderId: objectId });
    }
    filter.$or = orConditions;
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
