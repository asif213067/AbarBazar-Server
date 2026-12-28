import { Listing } from "../../../modules/listings/listing.model.js";
import {
  atDaysAgo,
  getListingReviewDaysAgo,
  mustNotBeNull,
} from "../helpers.js";
import { LISTING_SPECS } from "../specs/listings.js";
import type { SeedRunState } from "../types.js";

export async function seedListings(
  state: SeedRunState,
  referenceNow: Date
): Promise<number> {
  const adminRef = mustNotBeNull(state.users.get("admin"), "admin user");
  let createdCount = 0;

  for (const spec of LISTING_SPECS) {
    const sellerRef = mustNotBeNull(
      state.users.get(spec.sellerKey),
      `seller ${spec.sellerKey} for listing ${spec.key}`
    );
    const categoryRef = mustNotBeNull(
      state.categories.get(spec.categorySlug),
      `category ${spec.categorySlug} for listing ${spec.key}`
    );

    // Idempotent natural key retained from the original seed.
    const existing = await Listing.findOne({
      sellerId: sellerRef.id,
      title: spec.title,
    }).lean();

    if (existing) {
      state.listings.set(spec.key, {
        id: existing._id,
        created: false,
      });
      continue;
    }

    const createdAt = atDaysAgo(referenceNow, spec.listedDaysAgo, 9, 0);
    const reviewedAt =
      spec.status === "pending"
        ? null
        : atDaysAgo(referenceNow, getListingReviewDaysAgo(spec), 15, 0);
    const reviewedBy = spec.status === "pending" ? null : adminRef.id;

    const created = await Listing.create({
      title: spec.title,
      description: spec.description,
      images: [{ url: spec.imageUrl, fileId: null }],
      price: spec.price,
      categoryId: categoryRef.id,
      condition: spec.condition,
      location: spec.location,
      sellerId: sellerRef.id,
      status: spec.status,
      rejectionReason: spec.rejectionReason,
      reviewedBy,
      reviewedAt,
      isFeatured: spec.isFeatured,
      views: spec.views,
    });

    await Listing.collection.updateOne(
      { _id: created._id },
      { $set: { createdAt, updatedAt: reviewedAt ?? createdAt } }
    );

    state.listings.set(spec.key, {
      id: created._id,
      created: true,
    });
    createdCount += 1;
  }

  return createdCount;
}
