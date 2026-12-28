import { ObjectId, type Document } from "mongodb";
import { Types } from "mongoose";
import { getDb } from "../../config/db.js";
import { USER_COLLECTION } from "../../constants/user.js";
import { AppError } from "../../utils/AppError.js";
import { createNotificationSafe } from "../notifications/notification.service.js";
import { Order } from "../orders/order.model.js";
import { Payment } from "../payments/payment.model.js";
import {
  RefundRequest,
  type IRefundRequest,
} from "./refund.model.js";
import type {
  AdminRefundDecisionInput,
  CreateRefundRequestInput,
  ListRefundRequestsQuery,
  PaginatedRefundRequestsResult,
  RefundRequestDTO,
  RefundRequestWithDetailsDTO,
} from "./refund.types.js";

function isDuplicateKeyError(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code?: unknown }).code === 11000
  );
}

function toRefundRequestDTO(
  doc: IRefundRequest & { _id: Types.ObjectId }
): RefundRequestDTO {
  return {
    id: doc._id.toString(),
    orderId: doc.orderId.toString(),
    paymentId: doc.paymentId.toString(),
    buyerId: doc.buyerId.toString(),
    sellerId: doc.sellerId.toString(),
    amount: doc.amount,
    currency: doc.currency,
    paymentMethod: doc.paymentMethod,
    reason: doc.reason,
    explanation: doc.explanation ?? null,
    status: doc.status,
    adminId: doc.adminId ? doc.adminId.toString() : null,
    adminNote: doc.adminNote ?? null,
    reviewedAt: doc.reviewedAt ?? null,
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
  };
}

async function attachDetails(
  docs: Array<IRefundRequest & { _id: Types.ObjectId }>
): Promise<RefundRequestWithDetailsDTO[]> {
  if (docs.length === 0) return [];

  const orderIds = [...new Set(docs.map((d) => d.orderId.toString()))].map(
    (id) => new Types.ObjectId(id)
  );
  const paymentIds = [...new Set(docs.map((d) => d.paymentId.toString()))].map(
    (id) => new Types.ObjectId(id)
  );
  const userIds = [
    ...new Set(
      docs.flatMap((d) => [d.buyerId.toString(), d.sellerId.toString()])
    ),
  ].map((id) => new ObjectId(id));

  const [orders, payments, users] = await Promise.all([
    Order.find({ _id: { $in: orderIds } })
      .select({ status: 1, paymentStatus: 1, listingSnapshot: 1 })
      .lean(),
    Payment.find({ _id: { $in: paymentIds } })
      .select({ transactionId: 1, status: 1, method: 1 })
      .lean(),
    getDb()
      .collection(USER_COLLECTION)
      .find(
        { _id: { $in: userIds } },
        { projection: { name: 1, email: 1, businessName: 1 } }
      )
      .toArray(),
  ]);

  const orderMap = new Map(orders.map((o) => [o._id.toString(), o]));
  const paymentMap = new Map(payments.map((p) => [p._id.toString(), p]));
  const userMap = new Map<string, Document>(
    users.map((u) => [String(u._id), u])
  );

  return docs.map((doc) => {
    const order = orderMap.get(doc.orderId.toString());
    const payment = paymentMap.get(doc.paymentId.toString());
    const buyer = userMap.get(doc.buyerId.toString());
    const seller = userMap.get(doc.sellerId.toString());

    return {
      ...toRefundRequestDTO(doc),
      order: order
        ? {
            id: order._id.toString(),
            status: order.status,
            paymentStatus: order.paymentStatus,
            listingTitle: order.listingSnapshot?.title ?? "Order item",
            listingImageUrl: order.listingSnapshot?.imageUrl ?? null,
          }
        : null,
      payment: payment
        ? {
            id: payment._id.toString(),
            transactionId: payment.transactionId,
            status: payment.status,
            method: payment.method,
          }
        : null,
      buyer: buyer
        ? {
            id: String(buyer._id),
            name: typeof buyer.name === "string" ? buyer.name : "",
            email: typeof buyer.email === "string" ? buyer.email : "",
          }
        : null,
      seller: seller
        ? {
            id: String(seller._id),
            name: typeof seller.name === "string" ? seller.name : "",
            businessName:
              typeof seller.businessName === "string"
                ? seller.businessName
                : null,
          }
        : null,
    };
  });
}

async function notifyActiveAdmins(params: {
  title: string;
  message: string;
  relatedId: string;
}): Promise<void> {
  try {
    const admins = await getDb()
      .collection(USER_COLLECTION)
      .find(
        { role: "admin", isBanned: { $ne: true } },
        { projection: { _id: 1 } }
      )
      .toArray();

    await Promise.all(
      admins.map((admin) =>
        createNotificationSafe({
          userId: String(admin._id),
          type: "payment",
          title: params.title,
          message: params.message,
          relatedId: params.relatedId,
          relatedType: "refundRequest",
        })
      )
    );
  } catch (error) {
    console.error("Failed to notify admins of refund request:", error);
  }
}

export async function createRefundRequest(
  buyerId: string,
  input: CreateRefundRequestInput
): Promise<RefundRequestDTO> {
  if (!Types.ObjectId.isValid(input.orderId)) {
    throw new AppError(400, "Invalid order ID");
  }

  const orderObjectId = new Types.ObjectId(input.orderId);
  const order = await Order.findById(orderObjectId).lean();

  if (!order) {
    throw new AppError(404, "Order not found");
  }

  if (order.buyerId.toString() !== buyerId) {
    throw new AppError(403, "You can only request refunds for your own orders");
  }

  if (order.status === "refunded" || order.paymentStatus === "refunded") {
    throw new AppError(409, "This order has already been refunded");
  }

  if (order.status === "cancelled") {
    throw new AppError(409, "Cancelled orders are not eligible for a refund");
  }

  if (order.paymentStatus !== "paid") {
    throw new AppError(
      409,
      "Only paid orders are eligible for a refund request"
    );
  }

  const paidPayment = await Payment.findOne({
    orderId: order._id,
    status: "paid",
  })
    .sort({ verifiedAt: -1, createdAt: -1 })
    .lean();

  if (!paidPayment) {
    throw new AppError(
      409,
      "No verified paid payment record found for this order"
    );
  }

  const existingActive = await RefundRequest.findOne({
    orderId: order._id,
    status: { $in: ["pending", "approved"] },
  })
    .select({ _id: 1, status: 1 })
    .lean();

  if (existingActive) {
    throw new AppError(
      409,
      existingActive.status === "approved"
        ? "A refund has already been approved for this order"
        : "A refund request is already pending for this order"
    );
  }

  let created: IRefundRequest & { _id: Types.ObjectId };
  try {
    created = await RefundRequest.create({
      orderId: order._id,
      paymentId: paidPayment._id,
      buyerId: order.buyerId,
      sellerId: order.sellerId,
      amount: paidPayment.amount,
      currency: paidPayment.currency,
      paymentMethod: paidPayment.method,
      reason: input.reason,
      explanation: input.explanation?.trim() || null,
      status: "pending",
      adminId: null,
      adminNote: null,
      reviewedAt: null,
    });
  } catch (error) {
    if (isDuplicateKeyError(error)) {
      throw new AppError(
        409,
        "A refund request is already pending for this order"
      );
    }
    throw error;
  }

  await Promise.all([
    createNotificationSafe({
      userId: buyerId,
      type: "payment",
      title: "Refund request submitted",
      message: `Your in-app refund request for "${order.listingSnapshot.title}" has been submitted for admin review.`,
      relatedId: created._id.toString(),
      relatedType: "refundRequest",
    }),
    notifyActiveAdmins({
      title: "New refund request",
      message: `A refund request of ${paidPayment.currency} ${paidPayment.amount.toFixed(2)} was submitted for "${order.listingSnapshot.title}".`,
      relatedId: created._id.toString(),
    }),
  ]);

  return toRefundRequestDTO(created);
}

async function listWithFilter(
  filter: Record<string, unknown>,
  query: ListRefundRequestsQuery
): Promise<PaginatedRefundRequestsResult> {
  if (query.status) {
    filter.status = query.status;
  }

  const skip = (query.page - 1) * query.limit;

  const [docs, total] = await Promise.all([
    RefundRequest.find(filter)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(query.limit)
      .lean(),
    RefundRequest.countDocuments(filter),
  ]);

  const refundRequests = await attachDetails(docs);

  return {
    refundRequests,
    meta: {
      page: query.page,
      limit: query.limit,
      total,
      totalPages: total === 0 ? 0 : Math.ceil(total / query.limit),
    },
  };
}

export async function listMyRefundRequests(
  buyerId: string,
  query: ListRefundRequestsQuery
): Promise<PaginatedRefundRequestsResult> {
  return listWithFilter({ buyerId: new Types.ObjectId(buyerId) }, query);
}

export async function listAdminRefundRequests(
  query: ListRefundRequestsQuery
): Promise<PaginatedRefundRequestsResult> {
  return listWithFilter({}, query);
}

/**
 * In-app / demo refund approval ONLY.
 * Does NOT call Stripe or SSLCommerz refund APIs or transfer real money.
 * Preserves original transaction fields (transactionId, gatewaySessionId,
 * gatewayTransactionId, gatewayResponse, amount, currency).
 */
export async function approveRefundRequest(
  requestId: string,
  adminId: string,
  input: AdminRefundDecisionInput
): Promise<{ refundRequest: RefundRequestDTO; alreadyProcessed: boolean }> {
  if (!Types.ObjectId.isValid(requestId)) {
    throw new AppError(400, "Invalid refund request ID");
  }

  const objectId = new Types.ObjectId(requestId);
  const existing = await RefundRequest.findById(objectId).lean();
  if (!existing) {
    throw new AppError(404, "Refund request not found");
  }

  if (existing.status === "approved") {
    return {
      refundRequest: toRefundRequestDTO(existing),
      alreadyProcessed: true,
    };
  }

  if (existing.status !== "pending") {
    throw new AppError(
      409,
      `Only pending refund requests can be approved (current status: ${existing.status})`
    );
  }

  const now = new Date();
  const adminNote = input.adminNote?.trim() || null;

  // Step 1: Atomically lock and transition request from pending -> approved.
  const locked = await RefundRequest.findOneAndUpdate(
    { _id: objectId, status: "pending" },
    {
      $set: {
        status: "approved",
        adminId: new Types.ObjectId(adminId),
        adminNote,
        reviewedAt: now,
      },
    },
    { returnDocument: "after" }
  ).lean();

  if (!locked) {
    const latest = await RefundRequest.findById(objectId).lean();
    if (latest?.status === "approved") {
      return {
        refundRequest: toRefundRequestDTO(latest),
        alreadyProcessed: true,
      };
    }
    throw new AppError(409, "Refund request has already been processed");
  }

  // Step 2: Update Payment status -> refunded (preserving original tx metadata).
  let paymentUpdated = false;
  try {
    const paymentRes = await Payment.updateOne(
      { _id: locked.paymentId, status: "paid" },
      {
        $set: {
          status: "refunded",
          refundedAt: now,
          refundReason: adminNote || locked.explanation || locked.reason,
        },
      }
    );

    if (paymentRes.modifiedCount === 0) {
      const paymentCheck = await Payment.findById(locked.paymentId)
        .select({ status: 1 })
        .lean();
      if (paymentCheck?.status !== "refunded") {
        throw new AppError(
          409,
          "Associated payment record is no longer in paid status"
        );
      }
    } else {
      paymentUpdated = true;
    }

    // Step 3: Update Order status & paymentStatus -> refunded.
    const orderRes = await Order.updateOne(
      { _id: locked.orderId, paymentStatus: "paid" },
      {
        $set: {
          status: "refunded",
          paymentStatus: "refunded",
        },
      }
    );

    if (orderRes.modifiedCount === 0) {
      const orderCheck = await Order.findById(locked.orderId)
        .select({ status: 1, paymentStatus: 1 })
        .lean();
      if (orderCheck?.paymentStatus !== "refunded") {
        throw new AppError(
          409,
          "Associated order record is no longer in paid status"
        );
      }
    }
  } catch (error) {
    // Compensating rollback so records remain consistent.
    if (paymentUpdated) {
      await Payment.updateOne(
        { _id: locked.paymentId, status: "refunded" },
        {
          $set: {
            status: "paid",
            refundedAt: null,
            refundReason: null,
          },
        }
      ).catch((rollbackErr) =>
        console.error("Failed to rollback payment status:", rollbackErr)
      );
    }

    await RefundRequest.updateOne(
      { _id: objectId, status: "approved" },
      {
        $set: {
          status: "pending",
          adminId: null,
          adminNote: null,
          reviewedAt: null,
        },
      }
    ).catch((rollbackErr) =>
      console.error("Failed to rollback refund request status:", rollbackErr)
    );

    throw error;
  }

  await createNotificationSafe({
    userId: locked.buyerId.toString(),
    type: "payment",
    title: "Refund request approved",
    message: adminNote
      ? `Your in-app refund request (${locked.currency} ${locked.amount.toFixed(2)}) was approved. Note: ${adminNote} (Note: demo/in-app status update only — no real bank/card transfer is processed.)`
      : `Your in-app refund request (${locked.currency} ${locked.amount.toFixed(2)}) was approved. (Demo/in-app status update only — no real bank/card transfer is processed.)`,
    relatedId: locked._id.toString(),
    relatedType: "refundRequest",
  });

  return {
    refundRequest: toRefundRequestDTO(locked),
    alreadyProcessed: false,
  };
}

export async function rejectRefundRequest(
  requestId: string,
  adminId: string,
  input: AdminRefundDecisionInput
): Promise<RefundRequestDTO> {
  if (!Types.ObjectId.isValid(requestId)) {
    throw new AppError(400, "Invalid refund request ID");
  }

  const objectId = new Types.ObjectId(requestId);
  const existing = await RefundRequest.findById(objectId).lean();
  if (!existing) {
    throw new AppError(404, "Refund request not found");
  }

  if (existing.status !== "pending") {
    throw new AppError(
      409,
      `Only pending refund requests can be rejected (current status: ${existing.status})`
    );
  }

  const adminNote = input.adminNote?.trim() || null;

  const updated = await RefundRequest.findOneAndUpdate(
    { _id: objectId, status: "pending" },
    {
      $set: {
        status: "rejected",
        adminId: new Types.ObjectId(adminId),
        adminNote,
        reviewedAt: new Date(),
      },
    },
    { returnDocument: "after" }
  ).lean();

  if (!updated) {
    throw new AppError(409, "Refund request has already been processed");
  }

  await createNotificationSafe({
    userId: updated.buyerId.toString(),
    type: "payment",
    title: "Refund request rejected",
    message: adminNote
      ? `Your refund request (${updated.currency} ${updated.amount.toFixed(2)}) was rejected: ${adminNote}. Your order remains paid.`
      : `Your refund request (${updated.currency} ${updated.amount.toFixed(2)}) was rejected. Your order remains paid.`,
    relatedId: updated._id.toString(),
    relatedType: "refundRequest",
  });

  return toRefundRequestDTO(updated);
}
