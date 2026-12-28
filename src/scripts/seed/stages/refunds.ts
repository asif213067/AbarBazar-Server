import { Order } from "../../../modules/orders/order.model.js";
import { Payment } from "../../../modules/payments/payment.model.js";
import { RefundRequest } from "../../../modules/refunds/refund.model.js";
import { atDaysAgo, mustNotBeNull, seedObjectId } from "../helpers.js";
import { REFUND_SPECS } from "../specs/refunds.js";
import type { SeedRunState } from "../types.js";

export async function seedRefunds(
  state: SeedRunState,
  referenceNow: Date
): Promise<number> {
  const adminRef = mustNotBeNull(state.users.get("admin"), "admin user");
  let createdCount = 0;

  for (const spec of REFUND_SPECS) {
    const refundId = seedObjectId("refund", spec.key);
    const existing = await RefundRequest.findOne({ _id: refundId }).lean();

    if (existing) {
      state.refunds.set(spec.key, { id: existing._id, created: false });
      continue;
    }

    const orderRef = mustNotBeNull(
      state.orders.get(spec.orderKey),
      `order ${spec.orderKey} for refund ${spec.key}`
    );
    const paymentRef = mustNotBeNull(
      state.payments.get(spec.orderKey),
      `payment for order ${spec.orderKey} for refund ${spec.key}`
    );

    const orderDoc = await Order.findById(orderRef.id).lean();
    if (!orderDoc) {
      throw new Error(
        `Cannot create refund ${spec.key}: order ${spec.orderKey} not found`
      );
    }
    const paymentDoc = await Payment.findById(paymentRef.id).lean();
    if (!paymentDoc) {
      throw new Error(
        `Cannot create refund ${spec.key}: payment for order ${spec.orderKey} not found`
      );
    }

    const createdAt = atDaysAgo(referenceNow, spec.createdDaysAgo, 11, 0);
    const reviewedAt =
      spec.reviewedDaysAgo !== null
        ? atDaysAgo(referenceNow, spec.reviewedDaysAgo, 14, 0)
        : null;

    const created = await RefundRequest.create({
      _id: refundId,
      orderId: orderRef.id,
      paymentId: paymentRef.id,
      buyerId: orderDoc.buyerId,
      sellerId: orderDoc.sellerId,
      amount: orderDoc.amount,
      currency: paymentDoc.currency,
      paymentMethod: paymentDoc.method,
      reason: spec.reason,
      explanation: spec.explanation,
      status: spec.status,
      adminId: spec.status === "pending" ? null : adminRef.id,
      adminNote: spec.adminNote,
      reviewedAt,
    });

    await RefundRequest.collection.updateOne(
      { _id: created._id },
      { $set: { createdAt, updatedAt: reviewedAt ?? createdAt } }
    );

    state.refunds.set(spec.key, { id: created._id, created: true });
    createdCount += 1;
  }

  return createdCount;
}
