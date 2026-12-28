import { Listing } from "../../../modules/listings/listing.model.js";
import { WishlistItem } from "../../../modules/wishlist/wishlist.model.js";
import { atDaysAgo, mustNotBeNull } from "../helpers.js";
import { WISHLIST_SPECS } from "../specs/wishlists.js";
import type { SeedRunState, SeedStageResult } from "../types.js";

function timeOrNull(value: unknown): number | null {
  return value instanceof Date && !Number.isNaN(value.getTime())
    ? value.getTime()
    : null;
}

export async function seedWishlists(
  state: SeedRunState,
  referenceNow: Date
): Promise<SeedStageResult> {
  let createdCount = 0;
  const warnings: string[] = [];
  const skippedKeys: string[] = [];
  const nowMs = referenceNow.getTime();

  for (const spec of WISHLIST_SPECS) {
    const key = `${spec.userKey}::${spec.listingKey}`;
    const userRef = mustNotBeNull(
      state.users.get(spec.userKey),
      `user ${spec.userKey} for wishlist item ${key}`
    );
    const listingRef = mustNotBeNull(
      state.listings.get(spec.listingKey),
      `listing ${spec.listingKey} for wishlist item ${key}`
    );

    // Idempotent natural key: one wishlist row per user + listing.
    const existing = await WishlistItem.findOne({
      userId: userRef.id,
      listingId: listingRef.id,
    }).lean();

    if (existing) {
      state.wishlists.set(key, { id: existing._id, created: false });
      continue;
    }

    // Wishlists are only valid for currently available listings. If a
    // pre-existing listing has since been sold, skip instead of inventing an
    // invalid wishlist row (clean seed listings are always available here).
    const listingDoc = await Listing.findById(listingRef.id).lean();
    if (!listingDoc) {
      throw new Error(
        `Cannot create wishlist ${key}: listing ${spec.listingKey} not found`
      );
    }
    if (
      listingDoc.status !== "approved" &&
      listingDoc.status !== "active"
    ) {
      warnings.push(
        `Wishlist item ${key} was not created because pre-existing listing "${spec.listingKey}" is no longer available (status="${listingDoc.status}"). Existing data was preserved.`
      );
      skippedKeys.push(key);
      continue;
    }

    const plannedMs = atDaysAgo(
      referenceNow,
      spec.addedDaysAgo,
      20,
      0
    ).getTime();
    const listingCreatedMs = timeOrNull(listingDoc.createdAt);
    const listingReviewedMs = timeOrNull(listingDoc.reviewedAt);
    const earliestAllowed = Math.max(
      listingCreatedMs !== null ? listingCreatedMs + 1000 : 0,
      listingReviewedMs !== null ? listingReviewedMs : 0
    );
    let createdMs = plannedMs;
    if (createdMs < earliestAllowed) {
      createdMs = Math.min(earliestAllowed, nowMs);
      warnings.push(
        `Wishlist item ${key} createdAt was aligned to the existing listing's approval timestamp so it does not precede the listing.`
      );
    }
    const createdAt = new Date(createdMs);

    const created = await WishlistItem.create({
      userId: userRef.id,
      listingId: listingRef.id,
    });

    await WishlistItem.collection.updateOne(
      { _id: created._id },
      { $set: { createdAt, updatedAt: createdAt } }
    );

    state.wishlists.set(key, { id: created._id, created: true });
    createdCount += 1;
  }

  return { created: createdCount, warnings, skippedKeys };
}
