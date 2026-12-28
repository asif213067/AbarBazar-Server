import { Review } from "../../../modules/reviews/review.model.js";
import { atDaysAgo, mustNotBeNull } from "../helpers.js";
import { getOrderSpec } from "../specs/orders.js";
import { REVIEW_SPECS } from "../specs/reviews.js";
import type { SeedRunState } from "../types.js";

export async function seedReviews(
  state: SeedRunState,
  referenceNow: Date
): Promise<number> {
  let createdCount = 0;

  for (const spec of REVIEW_SPECS) {
    const orderRef = mustNotBeNull(
      state.orders.get(spec.orderKey),
      `order ${spec.orderKey} for review`
    );
    const orderSpec = getOrderSpec(spec.orderKey);
    const listingRef = mustNotBeNull(
      state.listings.get(orderSpec.listingKey),
      `listing ${orderSpec.listingKey} for review of ${spec.orderKey}`
    );
    const buyerRef = mustNotBeNull(
      state.users.get(orderSpec.buyerKey),
      `buyer ${orderSpec.buyerKey} for review of ${spec.orderKey}`
    );
    const sellerRef = mustNotBeNull(
      state.users.get(orderSpec.sellerKey),
      `seller ${orderSpec.sellerKey} for review of ${spec.orderKey}`
    );

    // Idempotent natural key: one review per order.
    const existing = await Review.findOne({ orderId: orderRef.id }).lean();
    if (existing) {
      state.reviews.set(spec.orderKey, {
        id: existing._id,
        created: false,
      });
      continue;
    }

    const createdAt = atDaysAgo(referenceNow, spec.createdDaysAgo, 18, 0);
    const created = await Review.create({
      orderId: orderRef.id,
      reviewerId: buyerRef.id,
      sellerId: sellerRef.id,
      listingId: listingRef.id,
      rating: spec.rating,
      comment: spec.comment,
    });

    await Review.collection.updateOne(
      { _id: created._id },
      { $set: { createdAt, updatedAt: createdAt } }
    );

    state.reviews.set(spec.orderKey, { id: created._id, created: true });
    createdCount += 1;
  }

  return createdCount;
}
