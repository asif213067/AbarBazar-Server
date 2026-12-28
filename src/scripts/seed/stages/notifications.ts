import { Listing } from "../../../modules/listings/listing.model.js";
import { Notification } from "../../../modules/notifications/notification.model.js";
import { Order } from "../../../modules/orders/order.model.js";
import { Payment } from "../../../modules/payments/payment.model.js";
import { RefundRequest } from "../../../modules/refunds/refund.model.js";
import { SellerApplication } from "../../../modules/sellers/sellerApplication.model.js";
import {
  atDaysAgo,
  mustNotBeNull,
  plusHours,
  resolveNotificationRelated,
  seedObjectId,
} from "../helpers.js";
import { NOTIFICATION_SPECS } from "../specs/notifications.js";
import type {
  SeedNotificationSpec,
  SeedRunState,
  SeedStageResult,
} from "../types.js";

function timeOrNull(value: unknown): number | null {
  return value instanceof Date && !Number.isNaN(value.getTime())
    ? value.getTime()
    : null;
}

/**
 * Mirrors the notification timeline checks in validateDatabase: a notification
 * may not predate the event timestamp on its related document. For freshly
 * seeded records the spec ordering already satisfies this; pre-existing related
 * records (for example seller applications created earlier) can require the
 * new notification timestamp to be aligned forward.
 */
async function getRelatedEarliestTimestamp(
  spec: SeedNotificationSpec,
  state: SeedRunState
): Promise<number | null> {
  const relatedKey = spec.relatedKey;
  if (!relatedKey) {
    return null;
  }
  const times: number[] = [];
  const push = (value: unknown): void => {
    const ms = timeOrNull(value);
    if (ms !== null) {
      times.push(ms);
    }
  };

  if (spec.relatedKind === "order") {
    const ref = state.orders.get(relatedKey);
    const doc = ref ? await Order.findById(ref.id).lean() : null;
    if (!doc) {
      return null;
    }
    push(doc.createdAt);
    if (spec.title === "Order shipped") {
      push(doc.shippedAt);
    } else if (spec.title === "Order delivered") {
      push(doc.deliveredAt);
    } else if (spec.title === "Order cancelled") {
      push(doc.cancelledAt);
    } else if (
      spec.title === "Payment successful" ||
      spec.title === "Order paid and confirmed"
    ) {
      const paymentRef = state.payments.get(relatedKey);
      const paymentDoc = paymentRef
        ? await Payment.findById(paymentRef.id).lean()
        : null;
      push(paymentDoc?.verifiedAt);
    } else if (
      spec.title === "Payment failed" ||
      spec.title === "Payment cancelled"
    ) {
      const paymentRef = state.payments.get(relatedKey);
      const paymentDoc = paymentRef
        ? await Payment.findById(paymentRef.id).lean()
        : null;
      push(paymentDoc?.createdAt);
    }
  } else if (spec.relatedKind === "listing") {
    const ref = state.listings.get(relatedKey);
    const doc = ref ? await Listing.findById(ref.id).lean() : null;
    if (!doc) {
      return null;
    }
    push(doc.createdAt);
    push(doc.reviewedAt);
  } else if (spec.relatedKind === "refundRequest") {
    const ref = state.refunds.get(relatedKey);
    const doc = ref ? await RefundRequest.findById(ref.id).lean() : null;
    if (!doc) {
      return null;
    }
    push(doc.createdAt);
    if (
      spec.title === "Refund request approved" ||
      spec.title === "Refund request rejected"
    ) {
      push(doc.reviewedAt);
    }
  } else if (spec.relatedKind === "sellerApplication") {
    const ref = state.sellerApplications.get(relatedKey);
    const doc = ref
      ? await SellerApplication.findById(ref.id).lean()
      : null;
    if (!doc) {
      return null;
    }
    push(doc.createdAt);
    push(doc.reviewedAt);
  }

  return times.length > 0 ? Math.max(...times) : null;
}

export async function seedNotifications(
  state: SeedRunState,
  referenceNow: Date
): Promise<SeedStageResult> {
  let createdCount = 0;
  const warnings: string[] = [];
  const skippedKeys: string[] = [];
  const nowMs = referenceNow.getTime();

  for (const spec of NOTIFICATION_SPECS) {
    const notificationId = seedObjectId("notification", spec.key);
    const existing = await Notification.findOne({
      _id: notificationId,
    }).lean();

    if (existing) {
      state.notifications.set(spec.key, {
        id: existing._id,
        created: false,
      });
      continue;
    }

    // A notification cannot exist without its related target. When a spec was
    // skipped because pre-existing data made it impossible, skip the dependent
    // notification too instead of writing a dangling reference.
    if (spec.relatedKind !== "none") {
      const relatedKey = spec.relatedKey;
      const relatedExists =
        relatedKey !== null &&
        (spec.relatedKind === "order"
          ? state.orders.has(relatedKey)
          : spec.relatedKind === "listing"
            ? state.listings.has(relatedKey)
            : spec.relatedKind === "refundRequest"
              ? state.refunds.has(relatedKey)
              : state.sellerApplications.has(relatedKey));
      if (!relatedExists) {
        warnings.push(
          `Notification ${spec.key} was not created because its related ${spec.relatedKind} "${String(relatedKey)}" was skipped or could not be resolved against pre-existing data.`
        );
        skippedKeys.push(spec.key);
        continue;
      }
    }

    const recipientRef = mustNotBeNull(
      state.users.get(spec.recipientKey),
      `recipient ${spec.recipientKey} for notification ${spec.key}`
    );
    const related = resolveNotificationRelated(spec, state);

    let createdAt = atDaysAgo(
      referenceNow,
      spec.createdDaysAgo,
      spec.createdHour,
      0
    );
    const earliestRelated = await getRelatedEarliestTimestamp(spec, state);
    if (earliestRelated !== null) {
      const earliestAllowed = earliestRelated + 60 * 1000;
      if (createdAt.getTime() < earliestAllowed) {
        const adjustedMs = Math.min(earliestAllowed, nowMs);
        if (adjustedMs !== createdAt.getTime()) {
          createdAt = new Date(adjustedMs);
          warnings.push(
            `Notification ${spec.key} createdAt was aligned to after the timestamp of its pre-existing related ${spec.relatedKind}.`
          );
        }
      }
    }

    const readAt = spec.isRead
      ? new Date(
          Math.min(
            plusHours(createdAt, 2).getTime(),
            Math.max(nowMs, createdAt.getTime())
          )
        )
      : null;

    const created = await Notification.create({
      _id: notificationId,
      userId: recipientRef.id,
      type: spec.type,
      title: spec.title,
      message: spec.message,
      relatedId: related.relatedId,
      relatedType: related.relatedType,
      isRead: spec.isRead,
      readAt,
    });

    await Notification.collection.updateOne(
      { _id: created._id },
      { $set: { createdAt, updatedAt: readAt ?? createdAt } }
    );

    state.notifications.set(spec.key, { id: created._id, created: true });
    createdCount += 1;
  }

  return { created: createdCount, warnings, skippedKeys };
}
