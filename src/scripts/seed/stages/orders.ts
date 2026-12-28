import { Types } from "mongoose";
import { Listing } from "../../../modules/listings/listing.model.js";
import {
  ACTIVE_ORDER_STATUSES,
  Order,
} from "../../../modules/orders/order.model.js";
import { atDaysAgo, mustNotBeNull, seedObjectId } from "../helpers.js";
import { getListingSpec } from "../specs/listings.js";
import { ORDER_SPECS } from "../specs/orders.js";
import { BUYER_SHIPPING_PROFILES } from "../specs/users.js";
import type { SeedRunState, SeedStageResult } from "../types.js";

export async function seedOrders(
  state: SeedRunState,
  referenceNow: Date
): Promise<SeedStageResult> {
  const adminRef = mustNotBeNull(state.users.get("admin"), "admin user");
  let createdCount = 0;
  const warnings: string[] = [];
  const skippedKeys: string[] = [];

  for (const spec of ORDER_SPECS) {
    const listingRef = mustNotBeNull(
      state.listings.get(spec.listingKey),
      `listing ${spec.listingKey} for order ${spec.key}`
    );
    const buyerRef = mustNotBeNull(
      state.users.get(spec.buyerKey),
      `buyer ${spec.buyerKey} for order ${spec.key}`
    );
    const sellerRef = mustNotBeNull(
      state.users.get(spec.sellerKey),
      `seller ${spec.sellerKey} for order ${spec.key}`
    );

    // Legacy orders keep the original natural lookup by listingId.
    const existing = spec.legacyLookup
      ? await Order.findOne({ listingId: listingRef.id }).lean()
      : await Order.findOne({ _id: seedObjectId("order", spec.key) }).lean();

    if (existing) {
      state.orders.set(spec.key, { id: existing._id, created: false });
      continue;
    }

    // Never fabricate a business-rule-violating order against pre-existing
    // listing state. On a clean seed these checks always pass; on drifted
    // databases an impossible spec is skipped with a warning instead.
    const listingDoc = await Listing.findById(listingRef.id).lean();
    if (!listingDoc) {
      throw new Error(
        `Cannot create order ${spec.key}: listing ${spec.listingKey} not found`
      );
    }

    if (spec.status === "cancelled") {
      const isAvailable =
        listingDoc.status === "approved" || listingDoc.status === "active";
      const activeOrderCount = await Order.countDocuments({
        listingId: listingRef.id,
        status: { $in: [...ACTIVE_ORDER_STATUSES] },
      });
      if (!isAvailable || activeOrderCount > 0) {
        const reason = `Order ${spec.key} was not created: a cancelled order requires an available listing with no active orders, but pre-existing listing "${spec.listingKey}" has status="${listingDoc.status}" and ${activeOrderCount} active order(s). Existing data was preserved.`;
        warnings.push(reason);
        skippedKeys.push(spec.key);
        continue;
      }
    } else if (listingDoc.status !== "sold") {
      const reason = `Order ${spec.key} was not created: listing "${spec.listingKey}" must be sold for an order, but pre-existing data has status="${listingDoc.status}". Existing data was preserved.`;
      warnings.push(reason);
      skippedKeys.push(spec.key);
      continue;
    }

    const listingSpec = getListingSpec(spec.listingKey);
    const shippingProfile = mustNotBeNull(
      BUYER_SHIPPING_PROFILES[spec.buyerKey],
      `shipping profile for ${spec.buyerKey}`
    );

    const createdAt = atDaysAgo(referenceNow, spec.createdDaysAgo, 9, 0);
    const shippedAt =
      spec.shippedDaysAgo !== null
        ? atDaysAgo(referenceNow, spec.shippedDaysAgo, 15, 0)
        : null;
    const deliveredAt =
      spec.deliveredDaysAgo !== null
        ? atDaysAgo(referenceNow, spec.deliveredDaysAgo, 17, 0)
        : null;
    const cancelledAt =
      spec.cancelledDaysAgo !== null
        ? atDaysAgo(referenceNow, spec.cancelledDaysAgo, 9, 0)
        : null;
    const cancelledBy =
      spec.cancelledBy === "buyer"
        ? buyerRef.id
        : spec.cancelledBy === "admin"
          ? adminRef.id
          : null;
    const updatedAt = deliveredAt ?? cancelledAt ?? shippedAt ?? createdAt;

    const orderId = spec.legacyLookup
      ? new Types.ObjectId()
      : seedObjectId("order", spec.key);

    const created = await Order.create({
      _id: orderId,
      buyerId: buyerRef.id,
      sellerId: sellerRef.id,
      listingId: listingRef.id,
      listingSnapshot: {
        title: listingSpec.title,
        price: listingSpec.price,
        imageUrl: listingSpec.imageUrl,
      },
      amount: spec.amount,
      status: spec.status,
      paymentStatus: spec.paymentStatus,
      shippingAddress: {
        fullName: shippingProfile.fullName,
        phone: shippingProfile.phone,
        addressLine: shippingProfile.addressLine,
        city: shippingProfile.city,
        postalCode: shippingProfile.postalCode ?? null,
        notes: shippingProfile.notes ?? null,
      },
      shippedAt,
      deliveredAt,
      cancelledAt,
      cancelledBy,
    });

    await Order.collection.updateOne(
      { _id: created._id },
      { $set: { createdAt, updatedAt } }
    );

    state.orders.set(spec.key, { id: created._id, created: true });
    createdCount += 1;
  }

  return { created: createdCount, warnings, skippedKeys };
}
