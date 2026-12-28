import { Payment } from "../../../modules/payments/payment.model.js";
import { atDaysAgo, mustNotBeNull } from "../helpers.js";
import { getOrderSpec } from "../specs/orders.js";
import { PAYMENT_SPECS } from "../specs/payments.js";
import type { SeedRunState, SeedStageResult } from "../types.js";

function buildGatewayResponse(
  status: "pending" | "paid" | "failed" | "cancelled" | "refunded",
  amount: number
): Record<string, unknown> {
  const base = { currency: "BDT", amount, demo: true };

  if (status === "paid") {
    return { ...base, status: "VALID" };
  }
  if (status === "refunded") {
    return { ...base, status: "VALID", refundStatus: "REFUNDED" };
  }
  if (status === "pending") {
    return { ...base, status: "PENDING" };
  }
  if (status === "failed") {
    return { ...base, status: "FAILED" };
  }
  return { ...base, status: "CANCELLED" };
}

export async function seedPayments(
  state: SeedRunState,
  referenceNow: Date
): Promise<SeedStageResult> {
  let createdCount = 0;
  const warnings: string[] = [];
  const skippedKeys: string[] = [];

  for (const spec of PAYMENT_SPECS) {
    const orderSpec = getOrderSpec(spec.orderKey);
    const orderRef = state.orders.get(spec.orderKey);
    if (!orderRef) {
      warnings.push(
        `Payment ${spec.transactionId} was not created because its order ${spec.orderKey} was skipped or could not be resolved against pre-existing data.`
      );
      skippedKeys.push(spec.orderKey);
      continue;
    }
    const buyerRef = mustNotBeNull(
      state.users.get(orderSpec.buyerKey),
      `buyer ${orderSpec.buyerKey} for payment ${spec.transactionId}`
    );

    const existing = await Payment.findOne({
      transactionId: spec.transactionId,
    }).lean();

    if (existing) {
      state.payments.set(spec.orderKey, {
        id: existing._id,
        created: false,
      });
      continue;
    }

    const createdAt = atDaysAgo(referenceNow, orderSpec.createdDaysAgo, 9, 5);
    const verifiedAt =
      spec.verifiedDaysAgo !== null
        ? atDaysAgo(referenceNow, spec.verifiedDaysAgo, 11, 0)
        : null;
    const refundedAt =
      spec.refundedDaysAgo !== null
        ? atDaysAgo(referenceNow, spec.refundedDaysAgo, 14, 0)
        : null;

    const isSslCommerz = spec.method === "sslcommerz";
    const compactTransactionId = spec.transactionId
      .toLowerCase()
      .replace(/[^a-z0-9]/g, "");
    const gatewaySessionId = isSslCommerz
      ? `ssl_session_${compactTransactionId}`
      : `cs_demo_${compactTransactionId}`;
    const gatewayTransactionId =
      spec.status === "paid" || spec.status === "refunded"
        ? isSslCommerz
          ? `ssl_txn_${compactTransactionId}`
          : `pi_demo_${compactTransactionId}`
        : null;

    let updatedAt: Date;
    if (spec.status === "pending") {
      updatedAt = createdAt;
    } else if (spec.status === "paid") {
      updatedAt = mustNotBeNull(
        verifiedAt,
        `verifiedAt for payment ${spec.transactionId}`
      );
    } else if (spec.status === "refunded") {
      updatedAt = mustNotBeNull(
        refundedAt,
        `refundedAt for payment ${spec.transactionId}`
      );
    } else if (spec.status === "failed") {
      updatedAt = atDaysAgo(referenceNow, orderSpec.createdDaysAgo, 12, 0);
    } else {
      updatedAt = atDaysAgo(referenceNow, orderSpec.createdDaysAgo, 17, 0);
    }

    const created = await Payment.create({
      orderId: orderRef.id,
      buyerId: buyerRef.id,
      transactionId: spec.transactionId,
      amount: orderSpec.amount,
      currency: "BDT",
      method: spec.method,
      status: spec.status,
      gatewaySessionId,
      gatewayTransactionId,
      gatewayResponse: buildGatewayResponse(spec.status, orderSpec.amount),
      refundReason: spec.refundReason,
      verifiedAt,
      refundedAt,
    });

    await Payment.collection.updateOne(
      { _id: created._id },
      { $set: { createdAt, updatedAt } }
    );

    state.payments.set(spec.orderKey, {
      id: created._id,
      created: true,
    });
    createdCount += 1;
  }

  return { created: createdCount, warnings, skippedKeys };
}
