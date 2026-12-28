import { ObjectId as MongoObjectId } from "mongodb";
import { getDb } from "../../config/db.js";
import { USER_COLLECTION } from "../../constants/user.js";
import { Category } from "../../modules/categories/category.model.js";
import { Listing } from "../../modules/listings/listing.model.js";
import { Notification } from "../../modules/notifications/notification.model.js";
import {
  ACTIVE_ORDER_STATUSES,
  Order,
} from "../../modules/orders/order.model.js";
import { Payment } from "../../modules/payments/payment.model.js";
import { RefundRequest } from "../../modules/refunds/refund.model.js";
import { Review } from "../../modules/reviews/review.model.js";
import { SellerApplication } from "../../modules/sellers/sellerApplication.model.js";
import { WishlistItem } from "../../modules/wishlist/wishlist.model.js";
import {
  isListingAvailableForWishlist,
  mustNotBeNull,
  resolveNotificationRelated,
  sameId,
  seedObjectId,
} from "./helpers.js";
import { getApplicationSpecs } from "./specs/applications.js";
import { INITIAL_CATEGORIES } from "./specs/categories.js";
import { LISTING_SPECS, getListingSpec } from "./specs/listings.js";
import { NOTIFICATION_SPECS } from "./specs/notifications.js";
import { ORDER_SPECS, getOrderSpec } from "./specs/orders.js";
import { PAYMENT_SPECS } from "./specs/payments.js";
import { REFUND_SPECS } from "./specs/refunds.js";
import { REVIEW_SPECS } from "./specs/reviews.js";
import {
  BUYER_SHIPPING_PROFILES,
  FALLBACK_APPLICANT_USER,
  INITIAL_USERS,
} from "./specs/users.js";
import { WISHLIST_SPECS } from "./specs/wishlists.js";
import type { SeedRunResult, SeedRunState } from "./types.js";

type Check = [condition: boolean, detail: string];

function fail(message: string): never {
  throw new Error(`Seed database validation failed: ${message}`);
}

function isDate(value: unknown): value is Date {
  return value instanceof Date && !Number.isNaN(value.getTime());
}

function sameTime(left: unknown, right: unknown): boolean {
  return isDate(left) && isDate(right) && left.getTime() === right.getTime();
}

function sameIdOrNull(left: unknown, right: unknown): boolean {
  const leftNull = left === null || left === undefined;
  const rightNull = right === null || right === undefined;
  if (leftNull || rightNull) {
    return leftNull && rightNull;
  }
  return sameId(left, right);
}

function collect(checks: Check[]): string[] {
  return checks.filter(([ok]) => !ok).map(([, detail]) => detail);
}

function reportMismatches(args: {
  created: boolean;
  label: string;
  mismatches: string[];
  warnings: string[];
}): void {
  if (args.mismatches.length === 0) {
    return;
  }
  const detail = args.mismatches.join("; ");
  if (args.created) {
    fail(`${args.label} created by this seed does not match: ${detail}`);
  }
  args.warnings.push(
    `Pre-existing ${args.label} differs from seed spec: ${detail}; preserved unchanged.`
  );
}

export async function validateSeededDatabase(
  state: SeedRunState,
  result: SeedRunResult,
  referenceNow: Date
): Promise<void> {
  const warnings = result.warnings;
  const db = getDb();
  const usersCollection = db.collection(USER_COLLECTION);
  const adminRef = mustNotBeNull(state.users.get("admin"), "admin state entry");
  const adminId = adminRef.id;
  const nowMs = referenceNow.getTime();

  // ---------------------------------------------------------------- users
  const userSpecs = [...INITIAL_USERS, FALLBACK_APPLICANT_USER];
  for (const spec of userSpecs) {
    const ref = state.users.get(spec.key);
    if (!ref) {
      continue;
    }
    const doc = await usersCollection.findOne({
      _id: new MongoObjectId(ref.id.toString()),
    });
    if (!doc) {
      fail(`user ${spec.email} is missing from collection "${USER_COLLECTION}"`);
    }

    const mismatches = collect([
      [
        String(doc.email ?? "").toLowerCase() === spec.email.toLowerCase(),
        `email=${String(doc.email)}`,
      ],
      [doc.name === spec.name, `name=${String(doc.name)}`],
      [doc.role === spec.role, `role=${String(doc.role)}`],
      [
        (doc.sellerStatus ?? null) === spec.sellerStatus,
        `sellerStatus=${String(doc.sellerStatus ?? null)}`,
      ],
      [
        (doc.businessName ?? null) === spec.businessName,
        `businessName=${String(doc.businessName ?? null)}`,
      ],
      [
        (doc.businessDescription ?? null) === spec.businessDescription,
        "businessDescription differs",
      ],
      [doc.phone === spec.phone, `phone=${String(doc.phone)}`],
      [doc.address === spec.address, "address differs"],
      [doc.isBanned === false, `isBanned=${String(doc.isBanned)}`],
      [
        doc.emailVerified === true,
        `emailVerified=${String(doc.emailVerified)}`,
      ],
    ]);

    if (mismatches.length > 0) {
      const message = `user ${spec.email} differs from seed spec: ${mismatches.join("; ")}`;
      if (ref.created) {
        fail(`${message}`);
      }
      // Tanvir may intentionally be an already-approved pre-existing account.
      if (spec.key !== "seller_pending") {
        warnings.push(`Pre-existing ${message}; preserved unchanged.`);
      }
    }

    const sameEmailCount = await usersCollection.countDocuments({
      email: doc.email,
    });
    if (sameEmailCount > 1) {
      const message = `user email ${String(doc.email)} appears ${sameEmailCount} times`;
      if (ref.created) {
        fail(message);
      }
      warnings.push(`Pre-existing data warning: ${message}.`);
    }
  }

  // --------------------------------------------------- seller applications
  const applicationSpecs = getApplicationSpecs(result.pendingApplicantKey);
  for (const spec of applicationSpecs) {
    const ref = mustNotBeNull(
      state.sellerApplications.get(spec.key),
      `seller application ${spec.key} state entry`
    );
    const userRef = mustNotBeNull(
      state.users.get(spec.userKey),
      `user ${spec.userKey} for application ${spec.key}`
    );
    const doc = await SellerApplication.findById(ref.id).lean();
    if (!doc) {
      fail(`seller application ${spec.key} is missing`);
    }

    const expectedReviewedBy = spec.status === "approved" ? adminId : null;
    const mismatches = collect([
      [sameId(doc.userId, userRef.id), `userId=${String(doc.userId)}`],
      [
        doc.businessName === spec.businessName,
        `businessName=${String(doc.businessName)}`,
      ],
      [
        doc.businessDescription === spec.businessDescription,
        "businessDescription differs",
      ],
      [
        doc.nidOrDocument === spec.nidOrDocument,
        "nidOrDocument differs",
      ],
      [doc.status === spec.status, `status=${String(doc.status)}`],
      [
        (doc.rejectionReason ?? null) === null,
        `rejectionReason=${String(doc.rejectionReason ?? null)}`,
      ],
      [
        sameIdOrNull(doc.reviewedBy, expectedReviewedBy),
        `reviewedBy=${String(doc.reviewedBy ?? null)}`,
      ],
      [
        spec.reviewedDaysAgo === null
          ? doc.reviewedAt == null
          : isDate(doc.reviewedAt),
        `reviewedAt=${String(doc.reviewedAt ?? null)}`,
      ],
      [isDate(doc.createdAt), "createdAt is missing or invalid"],
      [isDate(doc.updatedAt), "updatedAt is missing or invalid"],
      [
        !isDate(doc.createdAt) || !isDate(doc.reviewedAt)
          ? spec.reviewedDaysAgo === null
          : doc.reviewedAt.getTime() > doc.createdAt.getTime(),
        "reviewedAt must be after createdAt",
      ],
      [
        !isDate(doc.createdAt) ||
          !isDate(doc.updatedAt) ||
          doc.updatedAt.getTime() >= doc.createdAt.getTime(),
        "updatedAt must not precede createdAt",
      ],
    ]);

    reportMismatches({
      created: ref.created,
      label: `seller application ${spec.key}`,
      mismatches,
      warnings,
    });
  }

  // ----------------------------------------------------------- categories
  for (const spec of INITIAL_CATEGORIES) {
    const ref = mustNotBeNull(
      state.categories.get(spec.slug),
      `category ${spec.slug} state entry`
    );
    const doc = await Category.findById(ref.id).lean();
    if (!doc) {
      fail(`category ${spec.slug} is missing`);
    }
    const mismatches = collect([
      [doc.slug === spec.slug, `slug=${String(doc.slug)}`],
      [doc.name === spec.name, `name=${String(doc.name)}`],
      [doc.description === spec.description, "description differs"],
      [doc.image === spec.image, `image=${String(doc.image)}`],
      [doc.isActive === true, `isActive=${String(doc.isActive)}`],
      [isDate(doc.createdAt), "createdAt is missing or invalid"],
      [isDate(doc.updatedAt), "updatedAt is missing or invalid"],
    ]);
    reportMismatches({
      created: ref.created,
      label: `category ${spec.slug}`,
      mismatches,
      warnings,
    });
  }

  // ------------------------------------------------------------- listings
  for (const spec of LISTING_SPECS) {
    const ref = mustNotBeNull(
      state.listings.get(spec.key),
      `listing ${spec.key} state entry`
    );
    const sellerRef = mustNotBeNull(
      state.users.get(spec.sellerKey),
      `seller ${spec.sellerKey} for listing ${spec.key}`
    );
    const categoryRef = mustNotBeNull(
      state.categories.get(spec.categorySlug),
      `category ${spec.categorySlug} for listing ${spec.key}`
    );
    const doc = await Listing.findById(ref.id).lean();
    if (!doc) {
      fail(`listing ${spec.key} is missing`);
    }

    const isPending = spec.status === "pending";
    const primaryImage = doc.images?.[0];
    const mismatches = collect([
      [doc.title === spec.title, `title="${String(doc.title)}"`],
      [doc.description === spec.description, "description differs"],
      [
        doc.price === spec.price,
        `price=${String(doc.price)} (expected ${spec.price})`,
      ],
      [
        sameId(doc.categoryId, categoryRef.id),
        `categoryId=${String(doc.categoryId)}`,
      ],
      [
        sameId(doc.sellerId, sellerRef.id),
        `sellerId=${String(doc.sellerId)}`,
      ],
      [doc.condition === spec.condition, `condition=${String(doc.condition)}`],
      [doc.location === spec.location, `location=${String(doc.location)}`],
      [doc.status === spec.status, `status=${String(doc.status)}`],
      [
        (doc.rejectionReason ?? null) === spec.rejectionReason,
        `rejectionReason=${String(doc.rejectionReason ?? null)}`,
      ],
      [
        doc.isFeatured === spec.isFeatured,
        `isFeatured=${String(doc.isFeatured)}`,
      ],
      [doc.views === spec.views, `views=${String(doc.views)}`],
      [
        Array.isArray(doc.images) &&
          doc.images.length >= 1 &&
          doc.images.length <= 8,
        "images must contain between 1 and 8 items",
      ],
      [
        primaryImage?.url === spec.imageUrl,
        `primary image url=${String(primaryImage?.url)}`,
      ],
      [
        (primaryImage?.fileId ?? null) === null,
        `primary image fileId=${String(primaryImage?.fileId ?? null)}`,
      ],
      [
        isPending
          ? doc.reviewedBy == null
          : sameIdOrNull(doc.reviewedBy, adminId),
        `reviewedBy=${String(doc.reviewedBy ?? null)}`,
      ],
      [
        isPending ? doc.reviewedAt == null : isDate(doc.reviewedAt),
        `reviewedAt=${String(doc.reviewedAt ?? null)}`,
      ],
      [isDate(doc.createdAt), "createdAt is missing or invalid"],
      [isDate(doc.updatedAt), "updatedAt is missing or invalid"],
      [
        !isDate(doc.createdAt) || doc.createdAt.getTime() <= nowMs,
        "createdAt is in the future",
      ],
      [
        !isDate(doc.createdAt) ||
          !isDate(doc.reviewedAt) ||
          doc.reviewedAt.getTime() > doc.createdAt.getTime(),
        "reviewedAt must be after createdAt",
      ],
      [
        !isDate(doc.createdAt) ||
          !isDate(doc.updatedAt) ||
          doc.updatedAt.getTime() >= doc.createdAt.getTime(),
        "updatedAt must not precede createdAt",
      ],
    ]);

    reportMismatches({
      created: ref.created,
      label: `listing "${spec.title}" (${spec.key})`,
      mismatches,
      warnings,
    });
  }

  // --------------------------------------------------------------- orders
  for (const spec of ORDER_SPECS) {
    const ref = state.orders.get(spec.key);
    if (!ref) {
      if (result.skipped.orders.includes(spec.key)) {
        continue;
      }
      fail(`order ${spec.key} state entry gap without a skip record`);
    }
    const doc = await Order.findById(ref.id).lean();
    if (!doc) {
      fail(`order ${spec.key} is missing`);
    }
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
    const listingSpec = getListingSpec(spec.listingKey);
    const shippingProfile = mustNotBeNull(
      BUYER_SHIPPING_PROFILES[spec.buyerKey],
      `shipping profile for ${spec.buyerKey}`
    );
    const expectedCancelledBy =
      spec.cancelledBy === "buyer"
        ? buyerRef.id
        : spec.cancelledBy === "admin"
          ? adminId
          : null;

    const mismatches = collect([
      [sameId(doc.buyerId, buyerRef.id), `buyerId=${String(doc.buyerId)}`],
      [
        sameId(doc.sellerId, sellerRef.id),
        `sellerId=${String(doc.sellerId)}`,
      ],
      [
        sameId(doc.listingId, listingRef.id),
        `listingId=${String(doc.listingId)}`,
      ],
      [
        doc.listingSnapshot?.title === listingSpec.title,
        `listingSnapshot.title=${String(doc.listingSnapshot?.title)}`,
      ],
      [
        doc.listingSnapshot?.price === listingSpec.price,
        `listingSnapshot.price=${String(doc.listingSnapshot?.price)}`,
      ],
      [
        doc.listingSnapshot?.imageUrl === listingSpec.imageUrl,
        "listingSnapshot.imageUrl differs",
      ],
      [
        doc.amount === spec.amount,
        `amount=${String(doc.amount)} (expected ${spec.amount})`,
      ],
      [doc.status === spec.status, `status=${String(doc.status)}`],
      [
        doc.paymentStatus === spec.paymentStatus,
        `paymentStatus=${String(doc.paymentStatus)}`,
      ],
      [
        doc.shippingAddress?.fullName === shippingProfile.fullName,
        `shippingAddress.fullName=${String(doc.shippingAddress?.fullName)}`,
      ],
      [
        doc.shippingAddress?.phone === shippingProfile.phone,
        `shippingAddress.phone=${String(doc.shippingAddress?.phone)}`,
      ],
      [
        doc.shippingAddress?.addressLine === shippingProfile.addressLine,
        "shippingAddress.addressLine differs",
      ],
      [
        doc.shippingAddress?.city === shippingProfile.city,
        `shippingAddress.city=${String(doc.shippingAddress?.city)}`,
      ],
      [
        (doc.shippingAddress?.postalCode ?? null) ===
          (shippingProfile.postalCode ?? null),
        `shippingAddress.postalCode=${String(doc.shippingAddress?.postalCode ?? null)}`,
      ],
      [
        (doc.shippingAddress?.notes ?? null) ===
          (shippingProfile.notes ?? null),
        `shippingAddress.notes=${String(doc.shippingAddress?.notes ?? null)}`,
      ],
      [
        spec.shippedDaysAgo === null
          ? doc.shippedAt == null
          : isDate(doc.shippedAt),
        `shippedAt=${String(doc.shippedAt ?? null)}`,
      ],
      [
        spec.deliveredDaysAgo === null
          ? doc.deliveredAt == null
          : isDate(doc.deliveredAt),
        `deliveredAt=${String(doc.deliveredAt ?? null)}`,
      ],
      [
        spec.cancelledDaysAgo === null
          ? doc.cancelledAt == null
          : isDate(doc.cancelledAt),
        `cancelledAt=${String(doc.cancelledAt ?? null)}`,
      ],
      [
        sameIdOrNull(doc.cancelledBy, expectedCancelledBy),
        `cancelledBy=${String(doc.cancelledBy ?? null)}`,
      ],
      [isDate(doc.createdAt), "createdAt is missing or invalid"],
      [isDate(doc.updatedAt), "updatedAt is missing or invalid"],
      [
        !isDate(doc.createdAt) || doc.createdAt.getTime() <= nowMs,
        "createdAt is in the future",
      ],
      [
        !isDate(doc.createdAt) ||
          !isDate(doc.updatedAt) ||
          doc.updatedAt.getTime() >= doc.createdAt.getTime(),
        "updatedAt must not precede createdAt",
      ],
      [
        !isDate(doc.createdAt) ||
          !isDate(doc.shippedAt) ||
          doc.shippedAt.getTime() > doc.createdAt.getTime(),
        "shippedAt must be after createdAt",
      ],
      [
        !isDate(doc.shippedAt) ||
          !isDate(doc.deliveredAt) ||
          doc.deliveredAt.getTime() > doc.shippedAt.getTime(),
        "deliveredAt must be after shippedAt",
      ],
      [
        !isDate(doc.createdAt) ||
          !isDate(doc.cancelledAt) ||
          doc.cancelledAt.getTime() > doc.createdAt.getTime(),
        "cancelledAt must be after createdAt",
      ],
    ]);

    reportMismatches({
      created: ref.created,
      label: `order ${spec.key}`,
      mismatches,
      warnings,
    });

    // Order <-> listing business rules.
    const listingDoc = await Listing.findById(listingRef.id).lean();
    if (!listingDoc) {
      fail(`listing ${spec.listingKey} is missing for order ${spec.key}`);
    }
    const relationStrict = ref.created || listingRef.created;
    if (spec.status === "cancelled") {
      const restored =
        listingDoc.status === "approved" || listingDoc.status === "active";
      if (!restored) {
        const message = `cancelled order ${spec.key} must restore an available listing, but listing ${spec.listingKey} has status="${listingDoc.status}"`;
        if (relationStrict) {
          fail(message);
        }
        warnings.push(`Pre-existing data warning: ${message}.`);
      }
    } else if (listingDoc.status !== "sold") {
      const message = `order ${spec.key} requires listing ${spec.listingKey} to be sold, but found status="${listingDoc.status}"`;
      if (relationStrict) {
        fail(message);
      }
      warnings.push(`Pre-existing data warning: ${message}.`);
    }

    const activeOrderCount = await Order.countDocuments({
      listingId: listingRef.id,
      status: { $in: [...ACTIVE_ORDER_STATUSES] },
    });
    const expectedActiveOrders =
      spec.status === "cancelled" || spec.status === "refunded" ? 0 : 1;
    if (activeOrderCount !== expectedActiveOrders) {
      const message = `listing ${spec.listingKey} has ${activeOrderCount} active order(s); expected ${expectedActiveOrders} for order ${spec.key} (status=${spec.status})`;
      if (relationStrict) {
        fail(message);
      }
      warnings.push(`Pre-existing data warning: ${message}.`);
    }
  }

  // ------------------------------------------------------------- payments
  for (const spec of PAYMENT_SPECS) {
    const ref = state.payments.get(spec.orderKey);
    if (!ref) {
      if (result.skipped.payments.includes(spec.orderKey)) {
        continue;
      }
      fail(
        `payment ${spec.transactionId} state entry gap without a skip record`
      );
    }
    const orderRef = mustNotBeNull(
      state.orders.get(spec.orderKey),
      `order ${spec.orderKey} for payment ${spec.transactionId}`
    );
    const orderSpec = getOrderSpec(spec.orderKey);
    const buyerRef = mustNotBeNull(
      state.users.get(orderSpec.buyerKey),
      `buyer ${orderSpec.buyerKey} for payment ${spec.transactionId}`
    );
    const doc = await Payment.findById(ref.id).lean();
    if (!doc) {
      fail(`payment ${spec.transactionId} is missing`);
    }
    const orderDoc = await Order.findById(orderRef.id).lean();
    if (!orderDoc) {
      fail(`order ${spec.orderKey} is missing for payment ${spec.transactionId}`);
    }

    const mismatches = collect([
      [sameId(doc.orderId, orderRef.id), `orderId=${String(doc.orderId)}`],
      [sameId(doc.buyerId, buyerRef.id), `buyerId=${String(doc.buyerId)}`],
      [
        doc.transactionId === spec.transactionId,
        `transactionId=${String(doc.transactionId)}`,
      ],
      [
        doc.amount === orderDoc.amount && doc.amount === orderSpec.amount,
        `amount=${String(doc.amount)} (expected ${orderDoc.amount})`,
      ],
      [doc.currency === "BDT", `currency=${String(doc.currency)}`],
      [doc.method === spec.method, `method=${String(doc.method)}`],
      [doc.status === spec.status, `status=${String(doc.status)}`],
      [
        spec.verifiedDaysAgo === null
          ? doc.verifiedAt == null
          : isDate(doc.verifiedAt),
        `verifiedAt=${String(doc.verifiedAt ?? null)}`,
      ],
      [
        spec.refundedDaysAgo === null
          ? doc.refundedAt == null
          : isDate(doc.refundedAt),
        `refundedAt=${String(doc.refundedAt ?? null)}`,
      ],
      [
        (doc.refundReason ?? null) === spec.refundReason,
        `refundReason=${String(doc.refundReason ?? null)}`,
      ],
      [isDate(doc.createdAt), "createdAt is missing or invalid"],
      [isDate(doc.updatedAt), "updatedAt is missing or invalid"],
      [
        !isDate(doc.createdAt) || doc.createdAt.getTime() <= nowMs,
        "createdAt is in the future",
      ],
      [
        !isDate(doc.createdAt) ||
          !isDate(doc.updatedAt) ||
          doc.updatedAt.getTime() >= doc.createdAt.getTime(),
        "updatedAt must not precede createdAt",
      ],
      [
        !isDate(orderDoc.createdAt) ||
          !isDate(doc.createdAt) ||
          doc.createdAt.getTime() >= orderDoc.createdAt.getTime(),
        "payment createdAt must be after order createdAt",
      ],
      [
        !isDate(doc.verifiedAt) ||
          !isDate(doc.createdAt) ||
          doc.verifiedAt.getTime() > doc.createdAt.getTime(),
        "verifiedAt must be after payment createdAt",
      ],
      [
        !isDate(doc.refundedAt) ||
          !isDate(doc.verifiedAt) ||
          doc.refundedAt.getTime() > doc.verifiedAt.getTime(),
        "refundedAt must be after verifiedAt",
      ],
      [
        spec.status !== "pending" ||
          !isDate(doc.updatedAt) ||
          !isDate(doc.createdAt) ||
          doc.updatedAt.getTime() === doc.createdAt.getTime(),
        "pending payment updatedAt must equal createdAt",
      ],
      [
        spec.status !== "paid" ||
          !isDate(doc.updatedAt) ||
          !isDate(doc.verifiedAt) ||
          sameTime(doc.updatedAt, doc.verifiedAt),
        "paid payment updatedAt must equal verifiedAt",
      ],
      [
        spec.status !== "refunded" ||
          !isDate(doc.updatedAt) ||
          !isDate(doc.refundedAt) ||
          sameTime(doc.updatedAt, doc.refundedAt),
        "refunded payment updatedAt must equal refundedAt",
      ],
    ]);

    reportMismatches({
      created: ref.created,
      label: `payment ${spec.transactionId} (order ${spec.orderKey})`,
      mismatches,
      warnings,
    });
  }

  // -------------------------------------------------------------- refunds
  for (const spec of REFUND_SPECS) {
    const ref = mustNotBeNull(
      state.refunds.get(spec.key),
      `refund ${spec.key} state entry`
    );
    const orderRef = mustNotBeNull(
      state.orders.get(spec.orderKey),
      `order ${spec.orderKey} for refund ${spec.key}`
    );
    const paymentRef = mustNotBeNull(
      state.payments.get(spec.orderKey),
      `payment for order ${spec.orderKey} for refund ${spec.key}`
    );
    const orderSpec = getOrderSpec(spec.orderKey);
    const buyerRef = mustNotBeNull(
      state.users.get(orderSpec.buyerKey),
      `buyer ${orderSpec.buyerKey} for refund ${spec.key}`
    );
    const sellerRef = mustNotBeNull(
      state.users.get(orderSpec.sellerKey),
      `seller ${orderSpec.sellerKey} for refund ${spec.key}`
    );
    const doc = await RefundRequest.findById(ref.id).lean();
    if (!doc) {
      fail(`refund ${spec.key} is missing`);
    }
    const orderDoc = await Order.findById(orderRef.id).lean();
    const paymentDoc = await Payment.findById(paymentRef.id).lean();
    if (!orderDoc || !paymentDoc) {
      fail(`refund ${spec.key} is missing its order or payment`);
    }

    const expectedAdminId = spec.status === "pending" ? null : adminId;
    const mismatches = collect([
      [sameId(doc.orderId, orderRef.id), `orderId=${String(doc.orderId)}`],
      [
        sameId(doc.paymentId, paymentRef.id),
        `paymentId=${String(doc.paymentId)}`,
      ],
      [sameId(doc.buyerId, buyerRef.id), `buyerId=${String(doc.buyerId)}`],
      [
        sameId(doc.sellerId, sellerRef.id),
        `sellerId=${String(doc.sellerId)}`,
      ],
      [
        doc.amount === orderDoc.amount && doc.amount === paymentDoc.amount,
        `amount=${String(doc.amount)} (expected ${orderDoc.amount})`,
      ],
      [doc.currency === "BDT", `currency=${String(doc.currency)}`],
      [
        doc.paymentMethod === paymentDoc.method,
        `paymentMethod=${String(doc.paymentMethod)} (expected ${paymentDoc.method})`,
      ],
      [doc.reason === spec.reason, `reason=${String(doc.reason)}`],
      [
        (doc.explanation ?? null) === spec.explanation,
        "explanation differs",
      ],
      [doc.status === spec.status, `status=${String(doc.status)}`],
      [
        sameIdOrNull(doc.adminId, expectedAdminId),
        `adminId=${String(doc.adminId ?? null)}`,
      ],
      [
        (doc.adminNote ?? null) === spec.adminNote,
        `adminNote=${String(doc.adminNote ?? null)}`,
      ],
      [
        spec.reviewedDaysAgo === null
          ? doc.reviewedAt == null
          : isDate(doc.reviewedAt),
        `reviewedAt=${String(doc.reviewedAt ?? null)}`,
      ],
      [isDate(doc.createdAt), "createdAt is missing or invalid"],
      [isDate(doc.updatedAt), "updatedAt is missing or invalid"],
      [
        !isDate(doc.createdAt) || doc.createdAt.getTime() <= nowMs,
        "createdAt is in the future",
      ],
      [
        !isDate(doc.createdAt) ||
          !isDate(doc.reviewedAt) ||
          doc.reviewedAt.getTime() > doc.createdAt.getTime(),
        "reviewedAt must be after createdAt",
      ],
      [
        !isDate(doc.createdAt) ||
          !isDate(doc.updatedAt) ||
          doc.updatedAt.getTime() >= doc.createdAt.getTime(),
        "updatedAt must not precede createdAt",
      ],
      [
        spec.status === "pending" ||
          !isDate(doc.updatedAt) ||
          !isDate(doc.reviewedAt) ||
          sameTime(doc.updatedAt, doc.reviewedAt),
        "reviewed refund updatedAt must equal reviewedAt",
      ],
      [
        spec.status !== "pending" ||
          !isDate(doc.updatedAt) ||
          !isDate(doc.createdAt) ||
          sameTime(doc.updatedAt, doc.createdAt),
        "pending refund updatedAt must equal createdAt",
      ],
      [
        isDate(doc.createdAt) &&
          isDate(orderDoc.createdAt) &&
          doc.createdAt.getTime() >= orderDoc.createdAt.getTime(),
        "refund createdAt must not precede order createdAt",
      ],
    ]);

    reportMismatches({
      created: ref.created,
      label: `refund ${spec.key}`,
      mismatches,
      warnings,
    });

    // Refund -> order/payment business rules.
    const ruleChecks: Check[] = [];
    if (spec.status === "pending") {
      ruleChecks.push(
        [
          ["confirmed", "shipped", "delivered"].includes(orderDoc.status) &&
            orderDoc.paymentStatus === "paid" &&
            paymentDoc.status === "paid",
          `pending refund ${spec.key} must belong to a paid, non-refunded order and paid payment (order status=${orderDoc.status}, order paymentStatus=${orderDoc.paymentStatus}, payment status=${paymentDoc.status})`,
        ],
        [
          doc.adminId == null &&
            doc.adminNote == null &&
            doc.reviewedAt == null,
          `pending refund ${spec.key} must not have admin decision fields`,
        ]
      );
    } else if (spec.status === "rejected") {
      ruleChecks.push(
        [
          paymentDoc.status === "paid" &&
            orderDoc.paymentStatus === "paid" &&
            orderDoc.status !== "refunded" &&
            paymentDoc.refundedAt == null &&
            paymentDoc.refundReason == null,
          `rejected refund ${spec.key} must leave order and payment paid (order status=${orderDoc.status}, order paymentStatus=${orderDoc.paymentStatus}, payment status=${paymentDoc.status})`,
        ]
      );
    } else {
      ruleChecks.push(
        [
          orderDoc.status === "refunded" &&
            orderDoc.paymentStatus === "refunded" &&
            paymentDoc.status === "refunded",
          `approved refund ${spec.key} must mark order and payment refunded (order status=${orderDoc.status}, order paymentStatus=${orderDoc.paymentStatus}, payment status=${paymentDoc.status})`,
        ],
        [
          isDate(doc.reviewedAt) &&
            sameTime(paymentDoc.refundedAt, doc.reviewedAt),
          `approved refund ${spec.key} reviewedAt must match payment refundedAt`,
        ],
        [
          paymentDoc.refundReason === doc.adminNote,
          `approved refund ${spec.key} adminNote must match payment refundReason`,
        ]
      );
    }

    const ruleMismatches = collect(ruleChecks);
    if (ruleMismatches.length > 0) {
      const message = ruleMismatches.join("; ");
      if (ref.created) {
        fail(message);
      }
      warnings.push(`Pre-existing data warning: ${message}.`);
    }
  }

  // -------------------------------------------------------------- reviews
  for (const spec of REVIEW_SPECS) {
    const ref = mustNotBeNull(
      state.reviews.get(spec.orderKey),
      `review state entry for ${spec.orderKey}`
    );
    const orderRef = mustNotBeNull(
      state.orders.get(spec.orderKey),
      `order ${spec.orderKey} for review`
    );
    const orderSpec = getOrderSpec(spec.orderKey);
    const buyerRef = mustNotBeNull(
      state.users.get(orderSpec.buyerKey),
      `buyer ${orderSpec.buyerKey} for review of ${spec.orderKey}`
    );
    const sellerRef = mustNotBeNull(
      state.users.get(orderSpec.sellerKey),
      `seller ${orderSpec.sellerKey} for review of ${spec.orderKey}`
    );
    const listingRef = mustNotBeNull(
      state.listings.get(orderSpec.listingKey),
      `listing ${orderSpec.listingKey} for review of ${spec.orderKey}`
    );
    const doc = await Review.findById(ref.id).lean();
    if (!doc) {
      fail(`review for order ${spec.orderKey} is missing`);
    }
    const orderDoc = await Order.findById(orderRef.id).lean();
    if (!orderDoc) {
      fail(`order ${spec.orderKey} is missing for its review`);
    }

    const mismatches = collect([
      [sameId(doc.orderId, orderRef.id), `orderId=${String(doc.orderId)}`],
      [
        sameId(doc.reviewerId, buyerRef.id),
        `reviewerId=${String(doc.reviewerId)}`,
      ],
      [sameId(doc.sellerId, sellerRef.id), `sellerId=${String(doc.sellerId)}`],
      [
        sameId(doc.listingId, listingRef.id),
        `listingId=${String(doc.listingId)}`,
      ],
      [doc.rating === spec.rating, `rating=${String(doc.rating)}`],
      [doc.comment === spec.comment, "comment differs"],
      [isDate(doc.createdAt), "createdAt is missing or invalid"],
      [isDate(doc.updatedAt), "updatedAt is missing or invalid"],
      [
        orderDoc.status === "delivered" && orderDoc.paymentStatus === "paid",
        `order ${spec.orderKey} must be delivered and paid to be reviewed (status=${orderDoc.status}, paymentStatus=${orderDoc.paymentStatus})`,
      ],
      [
        isDate(orderDoc.deliveredAt) &&
          isDate(doc.createdAt) &&
          doc.createdAt.getTime() > orderDoc.deliveredAt.getTime(),
        "review createdAt must be after order deliveredAt",
      ],
      [
        !isDate(doc.createdAt) || doc.createdAt.getTime() <= nowMs,
        "createdAt is in the future",
      ],
      [
        !isDate(doc.createdAt) ||
          !isDate(doc.updatedAt) ||
          doc.updatedAt.getTime() >= doc.createdAt.getTime(),
        "updatedAt must not precede createdAt",
      ],
    ]);

    reportMismatches({
      created: ref.created,
      label: `review for order ${spec.orderKey}`,
      mismatches,
      warnings,
    });
  }

  // Reviews attached to seeded orders that are not part of our review specs
  // must also obey the "delivered orders only" rule (warn only if pre-existing).
  const trackedReviewIds = new Set(
    [...state.reviews.values()].map((entry) => entry.id.toString())
  );
  const seededOrderIds = [...state.orders.values()].map((entry) => entry.id);
  const orderKeyById = new Map(
    [...state.orders.entries()].map(([keys, entry]) => [
      entry.id.toString(),
      keys,
    ])
  );
  const seededOrderReviews = await Review.find({
    orderId: { $in: seededOrderIds },
  }).lean();
  for (const review of seededOrderReviews) {
    if (trackedReviewIds.has(review._id.toString())) {
      continue;
    }
    const orderDoc = await Order.findById(review.orderId).lean();
    if (!orderDoc) {
      continue;
    }
    if (orderDoc.status !== "delivered" || orderDoc.paymentStatus !== "paid") {
      warnings.push(
        `Pre-existing review ${review._id.toString()} on seeded order ${orderKeyById.get(String(review.orderId)) ?? "unknown"} is attached to status="${orderDoc.status}" and paymentStatus="${orderDoc.paymentStatus}"; preserved unchanged.`
      );
    }
  }

  // ------------------------------------------------------------ wishlists
  for (const spec of WISHLIST_SPECS) {
    const key = `${spec.userKey}::${spec.listingKey}`;
    const ref = state.wishlists.get(key);
    if (!ref) {
      if (result.skipped.wishlists.includes(key)) {
        continue;
      }
      fail(`wishlist ${key} state entry gap without a skip record`);
    }
    const userRef = mustNotBeNull(
      state.users.get(spec.userKey),
      `user ${spec.userKey} for wishlist ${key}`
    );
    const listingRef = mustNotBeNull(
      state.listings.get(spec.listingKey),
      `listing ${spec.listingKey} for wishlist ${key}`
    );
    const listingSpec = getListingSpec(spec.listingKey);
    const doc = await WishlistItem.findById(ref.id).lean();
    if (!doc) {
      fail(`wishlist ${key} is missing`);
    }
    const listingDoc = await Listing.findById(listingRef.id).lean();
    if (!listingDoc) {
      fail(`listing ${spec.listingKey} is missing for wishlist ${key}`);
    }

    const expectedAvailable = isListingAvailableForWishlist(listingSpec);
    const actualAvailable =
      listingDoc.status === "approved" || listingDoc.status === "active";
    const mismatches = collect([
      [sameId(doc.userId, userRef.id), `userId=${String(doc.userId)}`],
      [
        sameId(doc.listingId, listingRef.id),
        `listingId=${String(doc.listingId)}`,
      ],
      [isDate(doc.createdAt), "createdAt is missing or invalid"],
      [isDate(doc.updatedAt), "updatedAt is missing or invalid"],
      [
        expectedAvailable && actualAvailable,
        `listing ${spec.listingKey} must be available for wishlist, but found status="${listingDoc.status}"`,
      ],
      [
        isDate(doc.createdAt) &&
          isDate(listingDoc.createdAt) &&
          doc.createdAt.getTime() > listingDoc.createdAt.getTime(),
        "wishlist createdAt must be after listing createdAt",
      ],
      [
        !isDate(listingDoc.reviewedAt) ||
          !isDate(doc.createdAt) ||
          doc.createdAt.getTime() >= listingDoc.reviewedAt.getTime(),
        "wishlist createdAt must not precede listing approval",
      ],
      [
        !isDate(doc.createdAt) || doc.createdAt.getTime() <= nowMs,
        "createdAt is in the future",
      ],
      [
        !isDate(doc.createdAt) ||
          !isDate(doc.updatedAt) ||
          doc.updatedAt.getTime() >= doc.createdAt.getTime(),
        "updatedAt must not precede createdAt",
      ],
    ]);

    reportMismatches({
      created: ref.created,
      label: `wishlist entry ${key}`,
      mismatches,
      warnings,
    });
  }

  // -------------------------------------------------------- notifications
  for (const spec of NOTIFICATION_SPECS) {
    const ref = state.notifications.get(spec.key);
    if (!ref) {
      if (result.skipped.notifications.includes(spec.key)) {
        continue;
      }
      fail(`notification ${spec.key} state entry gap without a skip record`);
    }
    const recipientRef = mustNotBeNull(
      state.users.get(spec.recipientKey),
      `recipient ${spec.recipientKey} for notification ${spec.key}`
    );
    const expectedRelated = resolveNotificationRelated(spec, state);
    const expectedId = seedObjectId("notification", spec.key);
    const doc = await Notification.findById(ref.id).lean();
    if (!doc) {
      fail(`notification ${spec.key} is missing`);
    }

    const checks: Check[] = [
      [sameId(doc._id, expectedId), `_id=${String(doc._id)}`],
      [sameId(doc.userId, recipientRef.id), `userId=${String(doc.userId)}`],
      [doc.type === spec.type, `type=${String(doc.type)}`],
      [doc.title === spec.title, `title="${String(doc.title)}"`],
      [doc.message === spec.message, "message differs"],
      [
        sameIdOrNull(doc.relatedId, expectedRelated.relatedId),
        `relatedId=${String(doc.relatedId ?? null)}`,
      ],
      [
        (doc.relatedType ?? null) === expectedRelated.relatedType,
        `relatedType=${String(doc.relatedType ?? null)}`,
      ],
      [doc.isRead === spec.isRead, `isRead=${String(doc.isRead)}`],
      [
        spec.isRead ? isDate(doc.readAt) : doc.readAt == null,
        `readAt=${String(doc.readAt ?? null)}`,
      ],
      [isDate(doc.createdAt), "createdAt is missing or invalid"],
      [isDate(doc.updatedAt), "updatedAt is missing or invalid"],
      [
        !isDate(doc.createdAt) || doc.createdAt.getTime() <= nowMs,
        "createdAt is in the future",
      ],
      [
        !isDate(doc.createdAt) ||
          !isDate(doc.updatedAt) ||
          doc.updatedAt.getTime() >= doc.createdAt.getTime(),
        "updatedAt must not precede createdAt",
      ],
      [
        !spec.isRead ||
          !isDate(doc.createdAt) ||
          !isDate(doc.readAt) ||
          doc.readAt.getTime() >= doc.createdAt.getTime(),
        "readAt must not precede createdAt",
      ],
    ];

    if (isDate(doc.createdAt)) {
      const createdAt = doc.createdAt.getTime();
      const requireAfter = (
        timestamp: unknown,
        expected: string,
        label: string
      ): void => {
        if (isDate(timestamp)) {
          checks.push([
            createdAt >= timestamp.getTime(),
            `${label} createdAt must be at or after ${expected}`,
          ]);
        }
      };

      if (spec.relatedKind === "order" && spec.relatedKey) {
        const orderRef = mustNotBeNull(
          state.orders.get(spec.relatedKey),
          `order ${spec.relatedKey} for notification ${spec.key}`
        );
        const orderDoc = await Order.findById(orderRef.id).lean();
        if (orderDoc) {
          requireAfter(orderDoc.createdAt, "order createdAt", "order notification");
          if (spec.title === "Order shipped") {
            requireAfter(orderDoc.shippedAt, "order shippedAt", "shipped notification");
          } else if (spec.title === "Order delivered") {
            requireAfter(orderDoc.deliveredAt, "order deliveredAt", "delivered notification");
          } else if (spec.title === "Order cancelled") {
            requireAfter(orderDoc.cancelledAt, "order cancelledAt", "cancelled notification");
          } else if (
            spec.title === "Payment successful" ||
            spec.title === "Order paid and confirmed"
          ) {
            const paymentRef = state.payments.get(spec.relatedKey);
            const paymentDoc = paymentRef
              ? await Payment.findById(paymentRef.id).lean()
              : null;
            if (paymentDoc) {
              requireAfter(paymentDoc.verifiedAt, "payment verifiedAt", "payment notification");
            }
          } else if (
            spec.title === "Payment failed" ||
            spec.title === "Payment cancelled"
          ) {
            const paymentRef = state.payments.get(spec.relatedKey);
            const paymentDoc = paymentRef
              ? await Payment.findById(paymentRef.id).lean()
              : null;
            if (paymentDoc) {
              requireAfter(paymentDoc.createdAt, "payment createdAt", "payment notification");
            }
          }
        }
      } else if (spec.relatedKind === "listing" && spec.relatedKey) {
        const listingRef = state.listings.get(spec.relatedKey);
        const listingDoc = listingRef
          ? await Listing.findById(listingRef.id).lean()
          : null;
        if (listingDoc) {
          requireAfter(listingDoc.createdAt, "listing createdAt", "listing notification");
          requireAfter(listingDoc.reviewedAt, "listing reviewedAt", "listing moderation notification");
        }
      } else if (spec.relatedKind === "refundRequest" && spec.relatedKey) {
        const refundRef = state.refunds.get(spec.relatedKey);
        const refundDoc = refundRef
          ? await RefundRequest.findById(refundRef.id).lean()
          : null;
        if (refundDoc) {
          requireAfter(refundDoc.createdAt, "refund createdAt", "refund notification");
          if (
            spec.title === "Refund request approved" ||
            spec.title === "Refund request rejected"
          ) {
            requireAfter(refundDoc.reviewedAt, "refund reviewedAt", "refund decision notification");
          }
        }
      } else if (
        spec.relatedKind === "sellerApplication" &&
        spec.relatedKey
      ) {
        const appRef = state.sellerApplications.get(spec.relatedKey);
        const appDoc = appRef
          ? await SellerApplication.findById(appRef.id).lean()
          : null;
        if (appDoc) {
          requireAfter(appDoc.createdAt, "application createdAt", "application notification");
          requireAfter(appDoc.reviewedAt, "application reviewedAt", "application decision notification");
        }
      }
    }

    reportMismatches({
      created: ref.created,
      label: `notification ${spec.key}`,
      mismatches: collect(checks),
      warnings,
    });
  }

  // Skipped lists must only reference real spec keys and contain no duplicates.
  const skippedUniverse: Record<keyof SeedRunResult["skipped"], Set<string>> = {
    orders: new Set(ORDER_SPECS.map((spec) => spec.key)),
    payments: new Set(PAYMENT_SPECS.map((spec) => spec.orderKey)),
    wishlists: new Set(
      WISHLIST_SPECS.map((spec) => `${spec.userKey}::${spec.listingKey}`)
    ),
    notifications: new Set(NOTIFICATION_SPECS.map((spec) => spec.key)),
  };
  for (const category of Object.keys(
    skippedUniverse
  ) as Array<keyof SeedRunResult["skipped"]>) {
    const values = result.skipped[category];
    if (new Set(values).size !== values.length) {
      fail(`skipped ${category} contains duplicate keys`);
    }
    for (const key of values) {
      if (!skippedUniverse[category].has(key)) {
        fail(`skipped ${category} references unknown seed key "${key}"`);
      }
    }
  }

  // Counts for seed-managed records (strict for rows created in this run).
  // Keys skipped due to conflicting pre-existing data are counted separately
  // and are always reported via warnings.
  const expectedCounts: Array<[number, number, string]> = [
    [LISTING_SPECS.length, state.listings.size, "listings"],
    [
      ORDER_SPECS.length,
      state.orders.size + result.skipped.orders.length,
      "orders",
    ],
    [
      PAYMENT_SPECS.length,
      state.payments.size + result.skipped.payments.length,
      "payments",
    ],
    [REFUND_SPECS.length, state.refunds.size, "refunds"],
    [REVIEW_SPECS.length, state.reviews.size, "reviews"],
    [
      WISHLIST_SPECS.length,
      state.wishlists.size + result.skipped.wishlists.length,
      "wishlists",
    ],
    [
      NOTIFICATION_SPECS.length,
      state.notifications.size + result.skipped.notifications.length,
      "notifications",
    ],
  ];
  for (const [expected, actual, label] of expectedCounts) {
    if (expected !== actual) {
      fail(`${label}: expected ${expected} seed-managed records, resolved ${actual}`);
    }
  }

  // Fail if any record this run claims to have created cannot be found under
  // its deterministic / natural identifier after validation passes.
  if (result.created.listings > 0) {
    const createdListingCount = [...state.listings.values()].filter(
      (entry) => entry.created
    ).length;
    if (createdListingCount !== result.created.listings) {
      fail(
        `created listings count mismatch: result=${result.created.listings}, state=${createdListingCount}`
      );
    }
  }
}
