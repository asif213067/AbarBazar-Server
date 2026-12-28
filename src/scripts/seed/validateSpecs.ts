import type { SellerStatus, UserRole } from "../../constants/user.js";
import {
  getListingReviewDaysAgo,
  isListingAvailableForWishlist,
} from "./helpers.js";
import {
  APPROVED_APPLICATION_SPECS,
  PENDING_APPLICATION_SPECS,
  getApplicationSpecs,
} from "./specs/applications.js";
import { INITIAL_CATEGORIES } from "./specs/categories.js";
import { LISTING_SPECS } from "./specs/listings.js";
import { NOTIFICATION_SPECS } from "./specs/notifications.js";
import { ORDER_SPECS } from "./specs/orders.js";
import { PAYMENT_SPECS } from "./specs/payments.js";
import { REFUND_SPECS } from "./specs/refunds.js";
import { REVIEW_SPECS } from "./specs/reviews.js";
import {
  FALLBACK_APPLICANT_USER,
  INITIAL_USERS,
  BUYER_SHIPPING_PROFILES,
} from "./specs/users.js";
import { WISHLIST_SPECS } from "./specs/wishlists.js";
import type {
  SeedListingSpec,
  SeedNotificationSpec,
  SeedSellerApplicationSpec,
  SeedUserSpec,
} from "./types.js";

const ALLOWED_IMAGE_HOSTS = new Set(["images.pexels.com", "images.unsplash.com"]);

function assertSpec(condition: unknown, message: string): asserts condition {
  if (!condition) {
    throw new Error(`Seed spec validation failed: ${message}`);
  }
}

function assertUnique(values: string[], label: string): void {
  const seen = new Set<string>();
  for (const value of values) {
    assertSpec(!seen.has(value), `duplicate ${label}: ${value}`);
    seen.add(value);
  }
}

function assertImageUrl(url: string, label: string): void {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    throw new Error(`Seed spec validation failed: invalid ${label} URL: ${url}`);
  }
  assertSpec(parsed.protocol === "https:", `${label} must use HTTPS`);
  assertSpec(
    ALLOWED_IMAGE_HOSTS.has(parsed.hostname),
    `${label} must use an approved Unsplash or Pexels image host`
  );
  assertSpec(parsed.pathname.length > 5, `${label} must include an image path`);
}

function isUserRole(value: string): value is UserRole {
  return value === "admin" || value === "user" || value === "seller";
}

function isSellerStatus(value: string): value is SellerStatus {
  return value === "pending" || value === "approved" || value === "rejected";
}

function validateUsers(): {
  allUsers: SeedUserSpec[];
  approvedSellerKeys: Set<string>;
  buyerKeys: Set<string>;
} {
  const allUsers = [...INITIAL_USERS, FALLBACK_APPLICANT_USER];
  assertUnique(allUsers.map((user) => user.key), "user key");
  assertUnique(allUsers.map((user) => user.email.toLowerCase()), "user email");
  assertUnique(allUsers.map((user) => user.phone), "user phone");

  for (const user of allUsers) {
    assertSpec(isUserRole(user.role), `${user.key} has invalid role`);
    assertSpec(user.email.includes("@"), `${user.key} has invalid email`);
    assertSpec(user.name.trim().length >= 2, `${user.key} name is too short`);
    assertSpec(user.phone.trim().length >= 6, `${user.key} phone is too short`);
    assertSpec(user.address.trim().length >= 5, `${user.key} address is too short`);

    if (user.sellerStatus !== null) {
      assertSpec(
        isSellerStatus(user.sellerStatus),
        `${user.key} has invalid sellerStatus`
      );
    }
    if (user.role === "seller") {
      assertSpec(
        user.sellerStatus === "approved",
        `${user.key} must be an approved seller`
      );
      assertSpec(
        Boolean(user.businessName && user.businessName.trim().length >= 2),
        `${user.key} is missing businessName`
      );
      assertSpec(
        Boolean(
          user.businessDescription &&
            user.businessDescription.trim().length >= 10
        ),
        `${user.key} is missing businessDescription`
      );
    } else {
      assertSpec(
        user.businessName === null && user.businessDescription === null,
        `${user.key} should not have seller business fields`
      );
    }
  }

  const baseAdmins = INITIAL_USERS.filter((user) => user.role === "admin");
  assertSpec(baseAdmins.length === 1, "expected exactly one base admin");
  assertSpec(
    baseAdmins[0]?.email === "admin@abarbazar.com",
    "expected demo admin email is missing"
  );

  const approvedSellers = INITIAL_USERS.filter(
    (user) => user.role === "seller" && user.sellerStatus === "approved"
  );
  assertSpec(
    approvedSellers.length === 4,
    "expected four approved seller accounts on a clean seed"
  );

  const buyers = INITIAL_USERS.filter(
    (user) => user.role === "user" && user.sellerStatus === null
  );
  assertSpec(buyers.length === 6, "expected six buyer accounts on a clean seed");

  const basePendingApplicants = INITIAL_USERS.filter(
    (user) => user.role === "user" && user.sellerStatus === "pending"
  );
  assertSpec(
    basePendingApplicants.length === 1 &&
      basePendingApplicants[0]?.key === "seller_pending",
    "expected Tanvir as the base pending applicant"
  );
  assertSpec(
    FALLBACK_APPLICANT_USER.role === "user" &&
      FALLBACK_APPLICANT_USER.sellerStatus === "pending",
    "fallback applicant must be a user with pending seller status"
  );

  const approvedSellerKeys = new Set(approvedSellers.map((user) => user.key));
  const buyerKeys = new Set(buyers.map((user) => user.key));
  const buyerProfiles = Object.keys(BUYER_SHIPPING_PROFILES);
  assertSpec(
    buyerProfiles.length === buyerKeys.size &&
      buyerProfiles.every((key) => buyerKeys.has(key)),
    "every buyer must have exactly one shipping profile"
  );

  for (const buyer of buyers) {
    const profile = BUYER_SHIPPING_PROFILES[buyer.key];
    assertSpec(Boolean(profile), `missing shipping profile for ${buyer.key}`);
    assertSpec(
      profile?.fullName === buyer.name && profile?.phone === buyer.phone,
      `shipping profile for ${buyer.key} must match the user name and phone`
    );
    assertSpec(
      Boolean(profile?.addressLine && profile?.city),
      `shipping profile for ${buyer.key} is incomplete`
    );
  }

  return { allUsers, approvedSellerKeys, buyerKeys };
}

function validateApplications(
  allUsers: SeedUserSpec[],
  approvedSellerKeys: Set<string>
): void {
  const allUsersByKey = new Map(allUsers.map((user) => [user.key, user]));
  const scenarios: SeedSellerApplicationSpec[][] = [
    getApplicationSpecs("seller_pending"),
    getApplicationSpecs("seller_fallback_pending"),
  ];

  for (const specs of scenarios) {
    assertSpec(specs.length === 5, "expected four approved and one pending application");
    const approved = specs.filter((spec) => spec.status === "approved");
    const pending = specs.filter((spec) => spec.status === "pending");
    assertSpec(approved.length === 4, "expected four approved applications");
    assertSpec(pending.length === 1, "expected one pending application");
    assertUnique(specs.map((spec) => spec.key), "seller application key");

    for (const spec of specs) {
      const user = allUsersByKey.get(spec.userKey);
      assertSpec(Boolean(user), `application ${spec.key} references an unknown user`);
      assertSpec(
        spec.key === `${spec.userKey}:${spec.status}`,
        `application key ${spec.key} must match user and status`
      );
      assertSpec(
        spec.businessName.trim().length >= 2 &&
          spec.businessName.trim().length <= 100,
        `application ${spec.key} has invalid businessName`
      );
      assertSpec(
        spec.businessDescription.trim().length >= 10 &&
          spec.businessDescription.trim().length <= 1000,
        `application ${spec.key} has invalid businessDescription`
      );
      assertSpec(
        spec.nidOrDocument.trim().length >= 3 &&
          spec.nidOrDocument.trim().length <= 500,
        `application ${spec.key} has invalid NID/document reference`
      );
      assertSpec(
        spec.submittedDaysAgo >= 1,
        `application ${spec.key} must have been submitted in the past`
      );

      if (spec.status === "approved") {
        assertSpec(
          approvedSellerKeys.has(spec.userKey),
          `approved application ${spec.key} must belong to an approved seller`
        );
        assertSpec(
          spec.reviewedDaysAgo !== null &&
            spec.reviewedDaysAgo >= 0 &&
            spec.reviewedDaysAgo < spec.submittedDaysAgo,
          `approved application ${spec.key} has invalid review timeline`
        );
      } else {
        assertSpec(
          user?.sellerStatus === "pending" && user.role === "user",
          `pending application ${spec.key} must belong to a pending applicant`
        );
        assertSpec(
          spec.reviewedDaysAgo === null,
          `pending application ${spec.key} must not be reviewed`
        );
      }
    }
  }

  assertSpec(
    APPROVED_APPLICATION_SPECS.length === 4,
    "approved application list must have four entries"
  );
  assertSpec(
    Object.keys(PENDING_APPLICATION_SPECS).length === 2,
    "expected pending and fallback pending application specs"
  );
  for (const sellerKey of approvedSellerKeys) {
    assertSpec(
      APPROVED_APPLICATION_SPECS.some((spec) => spec.userKey === sellerKey),
      `missing approved application for ${sellerKey}`
    );
  }
}

function validateCategories(): void {
  assertSpec(INITIAL_CATEGORIES.length === 7, "expected seven seed categories");
  assertUnique(INITIAL_CATEGORIES.map((category) => category.slug), "category slug");
  assertUnique(INITIAL_CATEGORIES.map((category) => category.name), "category name");
  assertUnique(INITIAL_CATEGORIES.map((category) => category.image), "category image");

  for (const category of INITIAL_CATEGORIES) {
    assertSpec(
      category.name.trim().length >= 2 && category.name.trim().length <= 80,
      `category ${category.slug} has invalid name`
    );
    assertSpec(
      category.description.trim().length <= 500,
      `category ${category.slug} description is too long`
    );
    assertImageUrl(category.image, `category ${category.slug} image`);
  }

  assertSpec(
    INITIAL_CATEGORIES.some(
      (category) =>
        category.slug === "sports-fitness" && category.name === "Sports & Fitness"
    ),
    "Sports & Fitness category is required"
  );
}

function validateListings(
  approvedSellerKeys: Set<string>,
  buyerKeys: Set<string>
): Map<string, SeedListingSpec> {
  assertSpec(LISTING_SPECS.length === 40, "expected 40 seed listings");
  assertUnique(LISTING_SPECS.map((listing) => listing.key), "listing key");
  assertUnique(
    LISTING_SPECS.map((listing) => `${listing.sellerKey}::${listing.title}`),
    "listing seller/title pair"
  );
  assertUnique(LISTING_SPECS.map((listing) => listing.imageUrl), "listing image URL");

  const categorySlugs = new Set(INITIAL_CATEGORIES.map((category) => category.slug));
  const listingByKey = new Map<string, SeedListingSpec>();

  for (const listing of LISTING_SPECS) {
    assertSpec(
      !buyerKeys.has(listing.sellerKey) && !listing.key.startsWith("buyer_"),
      `listing ${listing.key} cannot belong to a buyer`
    );
    assertSpec(
      approvedSellerKeys.has(listing.sellerKey),
      `listing ${listing.key} must belong to an approved seller`
    );
    assertSpec(
      categorySlugs.has(listing.categorySlug),
      `listing ${listing.key} has an unknown category`
    );
    assertSpec(
      listing.title.trim().length >= 3 && listing.title.trim().length <= 120,
      `listing ${listing.key} title length is invalid`
    );
    assertSpec(
      listing.description.trim().length >= 10 &&
        listing.description.trim().length <= 3000,
      `listing ${listing.key} description length is invalid`
    );
    assertSpec(listing.price > 0, `listing ${listing.key} price must be positive`);
    assertSpec(
      listing.location.trim().length >= 2 && listing.location.trim().length <= 100,
      `listing ${listing.key} location is invalid`
    );
    assertSpec(
      Number.isInteger(listing.views) && listing.views >= 0,
      `listing ${listing.key} views must be a non-negative integer`
    );
    assertSpec(
      Number.isInteger(listing.listedDaysAgo) && listing.listedDaysAgo >= 1,
      `listing ${listing.key} must have a valid listedDaysAgo`
    );
    assertImageUrl(listing.imageUrl, `listing ${listing.key} image`);
    assertSpec(
      ["new", "like-new", "used", "refurbished"].includes(listing.condition),
      `listing ${listing.key} has an invalid condition`
    );

    if (listing.status === "approved" || listing.status === "active") {
      assertSpec(
        listing.rejectionReason === null,
        `available listing ${listing.key} must not have a rejection reason`
      );
      assertSpec(
        listing.listedDaysAgo >= 2,
        `available listing ${listing.key} must have been reviewed after listing`
      );
    } else if (listing.status === "pending") {
      assertSpec(
        listing.rejectionReason === null,
        `pending listing ${listing.key} must not have a rejection reason`
      );
      assertSpec(
        !listing.isFeatured && listing.views === 0,
        `pending listing ${listing.key} cannot be featured or have views`
      );
    } else if (listing.status === "rejected") {
      assertSpec(
        Boolean(
          listing.rejectionReason && listing.rejectionReason.trim().length >= 5
        ),
        `rejected listing ${listing.key} needs a rejection reason`
      );
      assertSpec(
        !listing.isFeatured && listing.views === 0 && listing.listedDaysAgo >= 2,
        `rejected listing ${listing.key} has invalid moderation fields`
      );
    } else if (listing.status === "sold") {
      assertSpec(
        listing.rejectionReason === null && !listing.isFeatured,
        `sold listing ${listing.key} has invalid moderation or featured fields`
      );
    } else {
      assertSpec(false, `listing ${listing.key} has an unsupported status`);
    }

    assertSpec(
      listing.isFeatured === false || listing.status === "approved" || listing.status === "active",
      `listing ${listing.key} cannot be featured while ${listing.status}`
    );
    listingByKey.set(listing.key, listing);
  }

  const approvedCount = LISTING_SPECS.filter(
    (listing) => listing.status === "approved" || listing.status === "active"
  ).length;
  const pendingCount = LISTING_SPECS.filter(
    (listing) => listing.status === "pending"
  ).length;
  const rejectedCount = LISTING_SPECS.filter(
    (listing) => listing.status === "rejected"
  ).length;
  const soldCount = LISTING_SPECS.filter(
    (listing) => listing.status === "sold"
  ).length;
  const featuredAvailableCount = LISTING_SPECS.filter(
    (listing) =>
      (listing.status === "approved" || listing.status === "active") &&
      listing.isFeatured
  ).length;

  assertSpec(approvedCount === 12, "expected 12 available listings");
  assertSpec(pendingCount === 5, "expected 5 pending listings");
  assertSpec(rejectedCount === 3, "expected 3 rejected listings");
  assertSpec(soldCount === 20, "expected 20 sold listings");
  assertSpec(
    featuredAvailableCount === 8,
    "expected 8 featured available listings"
  );

  return listingByKey;
}

function validateOrdersAndPayments(
  listingByKey: Map<string, SeedListingSpec>,
  buyerKeys: Set<string>,
  approvedSellerKeys: Set<string>
): void {
  assertSpec(ORDER_SPECS.length === 22, "expected 22 seed orders");
  assertSpec(PAYMENT_SPECS.length === 22, "expected 22 seed payments");
  assertUnique(ORDER_SPECS.map((order) => order.key), "order key");
  assertUnique(ORDER_SPECS.map((order) => order.listingKey), "order listing");
  assertUnique(PAYMENT_SPECS.map((payment) => payment.orderKey), "payment order");
  assertUnique(PAYMENT_SPECS.map((payment) => payment.transactionId), "transactionId");

  const orderByKey = new Map(ORDER_SPECS.map((order) => [order.key, order]));
  const paymentByOrderKey = new Map(
    PAYMENT_SPECS.map((payment) => [payment.orderKey, payment])
  );

  for (const order of ORDER_SPECS) {
    const listing = listingByKey.get(order.listingKey);
    assertSpec(Boolean(listing), `order ${order.key} references an unknown listing`);
    assertSpec(
      buyerKeys.has(order.buyerKey),
      `order ${order.key} must belong to a buyer`
    );
    assertSpec(
      approvedSellerKeys.has(order.sellerKey),
      `order ${order.key} must belong to an approved seller`
    );
    assertSpec(
      listing?.sellerKey === order.sellerKey,
      `order ${order.key} seller must match its listing seller`
    );
    assertSpec(
      order.amount === listing?.price,
      `order ${order.key} amount must match its listing price`
    );
    assertSpec(
      order.buyerKey !== order.sellerKey,
      `order ${order.key} buyer cannot be the seller`
    );
    assertSpec(
      Number.isInteger(order.createdDaysAgo) && order.createdDaysAgo >= 1,
      `order ${order.key} must be created in the past`
    );
    assertSpec(
      Boolean(listing && listing.listedDaysAgo > order.createdDaysAgo),
      `order ${order.key} must be created after listing ${order.listingKey}`
    );

    if (order.status === "pending") {
      assertSpec(
        order.paymentStatus === "unpaid" || order.paymentStatus === "failed",
        `pending order ${order.key} has an invalid paymentStatus`
      );
      assertSpec(
        order.shippedDaysAgo === null &&
          order.deliveredDaysAgo === null &&
          order.cancelledDaysAgo === null &&
          order.cancelledBy === null,
        `pending order ${order.key} must not have shipping, delivery, or cancellation timestamps`
      );
    } else if (order.status === "confirmed") {
      assertSpec(
        order.paymentStatus === "paid",
        `confirmed order ${order.key} must be paid`
      );
      assertSpec(
        order.shippedDaysAgo === null &&
          order.deliveredDaysAgo === null &&
          order.cancelledDaysAgo === null &&
          order.cancelledBy === null,
        `confirmed order ${order.key} must not have shipping or delivery timestamps`
      );
    } else if (order.status === "shipped") {
      assertSpec(
        order.paymentStatus === "paid",
        `shipped order ${order.key} must be paid`
      );
      assertSpec(
        order.shippedDaysAgo !== null &&
          order.shippedDaysAgo >= 0 &&
          order.shippedDaysAgo < order.createdDaysAgo,
        `shipped order ${order.key} needs a valid shippedAt timeline`
      );
      assertSpec(
        order.deliveredDaysAgo === null &&
          order.cancelledDaysAgo === null &&
          order.cancelledBy === null,
        `shipped order ${order.key} must not have delivery or cancellation timestamps`
      );
    } else if (order.status === "delivered" || order.status === "refunded") {
      assertSpec(
        order.paymentStatus === (order.status === "delivered" ? "paid" : "refunded"),
        `${order.status} order ${order.key} has an invalid paymentStatus`
      );
      assertSpec(
        order.shippedDaysAgo !== null &&
          order.deliveredDaysAgo !== null &&
          order.deliveredDaysAgo >= 0 &&
          order.shippedDaysAgo < order.createdDaysAgo &&
          order.deliveredDaysAgo < order.shippedDaysAgo,
        `${order.status} order ${order.key} needs a valid delivery timeline`
      );
      assertSpec(
        order.cancelledDaysAgo === null && order.cancelledBy === null,
        `${order.status} order ${order.key} must not have cancellation fields`
      );
    } else if (order.status === "cancelled") {
      assertSpec(
        order.paymentStatus === "unpaid" || order.paymentStatus === "failed",
        `cancelled order ${order.key} must not be paid`
      );
      assertSpec(
        order.shippedDaysAgo === null && order.deliveredDaysAgo === null,
        `cancelled order ${order.key} must not have shipping or delivery timestamps`
      );
      assertSpec(
        order.cancelledDaysAgo !== null &&
          order.cancelledDaysAgo >= 0 &&
          order.cancelledDaysAgo < order.createdDaysAgo &&
          order.cancelledBy !== null,
        `cancelled order ${order.key} needs a valid cancellation timeline`
      );
      assertSpec(
        listing ? isListingAvailableForWishlist(listing) : false,
        `cancelled order ${order.key} must restore an available listing`
      );
      assertSpec(
        listing?.isFeatured === false,
        `cancelled order ${order.key} listing should not be featured`
      );
    } else {
      assertSpec(false, `order ${order.key} has an unsupported status`);
    }

    if (order.status === "pending" || order.status === "confirmed") {
      assertSpec(
        order.shippedDaysAgo === null && order.deliveredDaysAgo === null,
        `order ${order.key} must not have shipped or delivered timestamps`
      );
    }

    const isSoldListingOrder = order.status !== "cancelled";
    assertSpec(
      listing?.status === (isSoldListingOrder ? "sold" : "approved"),
      `order ${order.key} does not match the status of listing ${order.listingKey}`
    );

    const payment = paymentByOrderKey.get(order.key);
    assertSpec(Boolean(payment), `missing payment spec for order ${order.key}`);
    if (!payment) {
      continue;
    }

    assertSpec(
      payment.method === "sslcommerz" || payment.method === "stripe",
      `payment ${payment.transactionId} has an invalid method`
    );

    if (order.status === "pending" && payment.status === "pending") {
      assertSpec(
        order.paymentStatus === "unpaid",
        `pending payment ${payment.transactionId} needs an unpaid order`
      );
    } else if (order.status === "pending" && payment.status === "failed") {
      assertSpec(
        order.paymentStatus === "failed",
        `failed payment ${payment.transactionId} needs a failed pending order`
      );
    } else if (
      (order.status === "confirmed" ||
        order.status === "shipped" ||
        order.status === "delivered") &&
      payment.status === "paid"
    ) {
      assertSpec(
        order.paymentStatus === "paid",
        `paid payment ${payment.transactionId} needs a paid order`
      );
    } else if (order.status === "cancelled" && payment.status === "cancelled") {
      assertSpec(
        order.paymentStatus === "unpaid",
        `cancelled payment ${payment.transactionId} needs an unpaid cancelled order`
      );
    } else if (order.status === "cancelled" && payment.status === "failed") {
      assertSpec(
        order.paymentStatus === "failed",
        `failed payment ${payment.transactionId} needs a failed cancelled order`
      );
    } else if (order.status === "refunded" && payment.status === "refunded") {
      assertSpec(
        order.paymentStatus === "refunded",
        `refunded payment ${payment.transactionId} needs a refunded order`
      );
    } else {
      assertSpec(
        false,
        `payment ${payment.transactionId} status ${payment.status} is incompatible with order ${order.key}`
      );
    }

    if (payment.status === "paid" || payment.status === "refunded") {
      assertSpec(
        payment.verifiedDaysAgo !== null &&
          payment.verifiedDaysAgo >= 0 &&
          payment.verifiedDaysAgo <= order.createdDaysAgo,
        `payment ${payment.transactionId} needs a valid verified timeline`
      );
    } else {
      assertSpec(
        payment.verifiedDaysAgo === null,
        `unverified payment ${payment.transactionId} must not have verifiedDaysAgo`
      );
    }

    if (payment.status === "refunded") {
      assertSpec(
        payment.refundedDaysAgo !== null &&
          payment.refundedDaysAgo >= 0 &&
          Boolean(payment.refundReason && payment.refundReason.trim().length >= 5),
        `refunded payment ${payment.transactionId} needs refund details`
      );
    } else {
      assertSpec(
        payment.refundedDaysAgo === null && payment.refundReason === null,
        `non-refunded payment ${payment.transactionId} must not have refund details`
      );
    }
  }

  for (const payment of PAYMENT_SPECS) {
    assertSpec(
      orderByKey.has(payment.orderKey),
      `payment ${payment.transactionId} references an unknown order`
    );
  }

  const orderStatusCounts = new Map<string, number>();
  for (const order of ORDER_SPECS) {
    orderStatusCounts.set(order.status, (orderStatusCounts.get(order.status) ?? 0) + 1);
  }
  const expectedOrderStatuses: Array<[string, number]> = [
    ["pending", 2],
    ["confirmed", 2],
    ["shipped", 2],
    ["delivered", 12],
    ["cancelled", 2],
    ["refunded", 2],
  ];
  for (const [status, count] of expectedOrderStatuses) {
    assertSpec(
      orderStatusCounts.get(status) === count,
      `expected ${count} ${status} orders`
    );
  }

  const paymentStatusCounts = new Map<string, number>();
  for (const payment of PAYMENT_SPECS) {
    paymentStatusCounts.set(
      payment.status,
      (paymentStatusCounts.get(payment.status) ?? 0) + 1
    );
  }
  const expectedPaymentStatuses: Array<[string, number]> = [
    ["paid", 16],
    ["pending", 1],
    ["failed", 2],
    ["cancelled", 1],
    ["refunded", 2],
  ];
  for (const [status, count] of expectedPaymentStatuses) {
    assertSpec(
      paymentStatusCounts.get(status) === count,
      `expected ${count} ${status} payments`
    );
  }

  assertSpec(
    ORDER_SPECS.filter((order) => order.legacyLookup).length === 2,
    "expected two legacy orders"
  );
  assertSpec(
    ORDER_SPECS.find((order) => order.key === "order_keyboard")?.status ===
      "delivered",
    "legacy keyboard order must remain delivered"
  );
  assertSpec(
    ORDER_SPECS.find((order) => order.key === "order_backpack")?.status ===
      "confirmed",
    "legacy backpack order must remain confirmed"
  );

  const soldListings = LISTING_SPECS.filter((listing) => listing.status === "sold");
  const soldListingKeysWithOrders = new Set(
    ORDER_SPECS.filter((order) => order.status !== "cancelled").map(
      (order) => order.listingKey
    )
  );
  assertSpec(
    soldListings.length === soldListingKeysWithOrders.size &&
      soldListings.every((listing) => soldListingKeysWithOrders.has(listing.key)),
    "every sold listing must have exactly one non-cancelled order"
  );
}

function validateRefunds(): void {
  assertSpec(REFUND_SPECS.length === 6, "expected 6 refund requests");
  assertUnique(REFUND_SPECS.map((refund) => refund.key), "refund key");
  assertUnique(REFUND_SPECS.map((refund) => refund.orderKey), "refund order");
  assertUnique(REFUND_SPECS.map((refund) => refund.reason), "refund reason");

  const orderByKey = new Map(ORDER_SPECS.map((order) => [order.key, order]));
  const paymentByOrderKey = new Map(
    PAYMENT_SPECS.map((payment) => [payment.orderKey, payment])
  );
  const expectedReasons = new Set([
    "item_not_received",
    "damaged_item",
    "not_as_described",
    "wrong_item",
    "changed_mind",
    "other",
  ]);
  assertSpec(
    REFUND_SPECS.every((refund) => expectedReasons.has(refund.reason)),
    "all refund reasons must be covered"
  );

  const statusCounts = new Map<string, number>();
  const pendingOrderStatuses: string[] = [];
  const rejectedOrderStatuses: string[] = [];

  for (const refund of REFUND_SPECS) {
    const order = orderByKey.get(refund.orderKey);
    const payment = paymentByOrderKey.get(refund.orderKey);
    assertSpec(Boolean(order && payment), `refund ${refund.key} has unknown order`);
    if (!order || !payment) {
      continue;
    }

    assertSpec(
      refund.explanation.trim().length >= 10 &&
        refund.explanation.trim().length <= 1000,
      `refund ${refund.key} explanation is invalid`
    );
    assertSpec(
      Number.isInteger(refund.createdDaysAgo) && refund.createdDaysAgo >= 0,
      `refund ${refund.key} createdDaysAgo must be a non-negative integer`
    );
    assertSpec(
      refund.createdDaysAgo < order.createdDaysAgo,
      `refund ${refund.key} must be requested after its order was created`
    );

    if (order.status === "confirmed") {
      // Pending refunds on confirmed orders are allowed before shipment.
    } else if (order.shippedDaysAgo !== null) {
      assertSpec(
        refund.createdDaysAgo < order.shippedDaysAgo,
        `refund ${refund.key} must be requested after the order was shipped`
      );
    }
    if (order.deliveredDaysAgo !== null) {
      assertSpec(
        refund.createdDaysAgo < order.deliveredDaysAgo,
        `refund ${refund.key} must be requested after delivery`
      );
    }

    statusCounts.set(refund.status, (statusCounts.get(refund.status) ?? 0) + 1);

    if (refund.status === "pending") {
      assertSpec(
        ["confirmed", "shipped", "delivered"].includes(order.status) &&
          order.paymentStatus === "paid" &&
          payment.status === "paid",
        `pending refund ${refund.key} must belong to a paid, non-refunded order`
      );
      assertSpec(
        refund.reviewedDaysAgo === null &&
          refund.adminNote === null,
        `pending refund ${refund.key} must not have admin review fields`
      );
      pendingOrderStatuses.push(order.status);
    } else if (refund.status === "rejected") {
      assertSpec(
        ["shipped", "delivered"].includes(order.status) &&
          order.paymentStatus === "paid" &&
          payment.status === "paid",
        `rejected refund ${refund.key} must leave its order and payment paid`
      );
      assertSpec(
        refund.reviewedDaysAgo !== null &&
          refund.reviewedDaysAgo >= 0 &&
          refund.reviewedDaysAgo < refund.createdDaysAgo,
        `rejected refund ${refund.key} has an invalid review timeline`
      );
      assertSpec(
        Boolean(refund.adminNote && refund.adminNote.trim().length >= 5),
        `rejected refund ${refund.key} needs an admin note`
      );
      rejectedOrderStatuses.push(order.status);
    } else if (refund.status === "approved") {
      assertSpec(
        order.status === "refunded" &&
          order.paymentStatus === "refunded" &&
          payment.status === "refunded",
        `approved refund ${refund.key} must have refunded order and payment records`
      );
      assertSpec(
        refund.reviewedDaysAgo !== null &&
          refund.reviewedDaysAgo >= 0 &&
          refund.reviewedDaysAgo < refund.createdDaysAgo,
        `approved refund ${refund.key} has an invalid review timeline`
      );
      assertSpec(
        Boolean(refund.adminNote && refund.adminNote.trim().length >= 5),
        `approved refund ${refund.key} needs an admin note`
      );
      assertSpec(
        payment.refundedDaysAgo === refund.reviewedDaysAgo &&
          payment.refundReason === refund.adminNote,
        `approved refund ${refund.key} must match the payment refund details`
      );
    } else {
      assertSpec(false, `refund ${refund.key} has an unsupported status`);
    }
  }

  assertSpec(statusCounts.get("pending") === 2, "expected 2 pending refunds");
  assertSpec(statusCounts.get("rejected") === 2, "expected 2 rejected refunds");
  assertSpec(statusCounts.get("approved") === 2, "expected 2 approved refunds");
  assertSpec(
    pendingOrderStatuses.includes("confirmed") &&
      pendingOrderStatuses.includes("shipped"),
    "pending refunds must cover a confirmed order and a shipped order"
  );
  assertSpec(
    rejectedOrderStatuses.includes("shipped") &&
      rejectedOrderStatuses.includes("delivered"),
    "rejected refunds must cover a shipped order and a delivered order"
  );

  const refundedOrders = ORDER_SPECS.filter((order) => order.status === "refunded");
  assertSpec(refundedOrders.length === 2, "expected two refunded orders");
  assertSpec(
    refundedOrders.every((order) =>
      REFUND_SPECS.some(
        (refund) => refund.orderKey === order.key && refund.status === "approved"
      )
    ),
    "every refunded order must have an approved refund request"
  );
}

function validateReviewsAndWishlists(
  listingByKey: Map<string, SeedListingSpec>,
  buyerKeys: Set<string>
): void {
  assertSpec(REVIEW_SPECS.length === 11, "expected 11 reviews");
  assertUnique(REVIEW_SPECS.map((review) => review.orderKey), "review order");

  const orderByKey = new Map(ORDER_SPECS.map((order) => [order.key, order]));
  for (const review of REVIEW_SPECS) {
    const order = orderByKey.get(review.orderKey);
    assertSpec(Boolean(order), `review references unknown order ${review.orderKey}`);
    assertSpec(
      order?.status === "delivered",
      `review for ${review.orderKey} requires a delivered order`
    );
    assertSpec(
      order?.paymentStatus === "paid",
      `review for ${review.orderKey} requires a paid order`
    );
    assertSpec(
      Number.isInteger(review.rating) && review.rating >= 1 && review.rating <= 5,
      `review for ${review.orderKey} has an invalid rating`
    );
    assertSpec(
      review.comment.trim().length >= 3 && review.comment.trim().length <= 1000,
      `review for ${review.orderKey} has an invalid comment`
    );
    assertSpec(
      Number.isInteger(review.createdDaysAgo) &&
        review.createdDaysAgo >= 0 &&
        order?.deliveredDaysAgo !== null &&
        order?.deliveredDaysAgo !== undefined &&
        review.createdDaysAgo < order.deliveredDaysAgo,
      `review for ${review.orderKey} must be created after delivery`
    );
  }

  const deliveredOrders = ORDER_SPECS.filter((order) => order.status === "delivered");
  const reviewedOrderKeys = new Set(REVIEW_SPECS.map((review) => review.orderKey));
  assertSpec(deliveredOrders.length === 12, "expected 12 delivered orders");
  assertSpec(
    deliveredOrders.filter((order) => reviewedOrderKeys.has(order.key)).length === 11,
    "expected 11 of 12 delivered orders to be reviewed"
  );
  assertSpec(
    REVIEW_SPECS.some((review) => review.orderKey === "order_keyboard"),
    "legacy keyboard review must be retained"
  );
  assertSpec(
    !ORDER_SPECS.some(
      (order) => order.status === "refunded" && reviewedOrderKeys.has(order.key)
    ),
    "refunded orders must not be reviewed"
  );

  assertSpec(WISHLIST_SPECS.length === 24, "expected 24 wishlist entries");
  assertUnique(
    WISHLIST_SPECS.map((item) => `${item.userKey}::${item.listingKey}`),
    "wishlist user/listing pair"
  );

  const legacyWishlistPairs = new Set([
    "buyer_nusrat::thinkpad",
    "buyer_nusrat::chair",
    "buyer_arif::bicycle",
    "buyer_arif::books_bundle",
  ]);
  for (const pair of legacyWishlistPairs) {
    assertSpec(
      WISHLIST_SPECS.some((item) => `${item.userKey}::${item.listingKey}` === pair),
      `legacy wishlist entry ${pair} must be retained`
    );
  }

  for (const item of WISHLIST_SPECS) {
    const listing = listingByKey.get(item.listingKey);
    assertSpec(
      buyerKeys.has(item.userKey),
      `wishlist entry for ${item.listingKey} must belong to a buyer`
    );
    assertSpec(
      Boolean(listing),
      `wishlist entry references unknown listing ${item.listingKey}`
    );
    assertSpec(
      listing ? isListingAvailableForWishlist(listing) : false,
      `wishlist listing ${item.listingKey} must be currently available`
    );
    assertSpec(
      Number.isInteger(item.addedDaysAgo) && item.addedDaysAgo >= 0,
      `wishlist entry for ${item.listingKey} has invalid addedDaysAgo`
    );
  }
}

function validateNotifications(
  allUsers: SeedUserSpec[],
  listingByKey: Map<string, SeedListingSpec>
): void {
  assertSpec(NOTIFICATION_SPECS.length === 38, "expected 38 notifications");
  assertUnique(NOTIFICATION_SPECS.map((notice) => notice.key), "notification key");
  assertUnique(
    NOTIFICATION_SPECS.map((notice) => notice.key),
    "notification deterministic id key"
  );

  const userKeys = new Set(allUsers.map((user) => user.key));
  const orderByKey = new Map(ORDER_SPECS.map((order) => [order.key, order]));
  const refundByKey = new Map(REFUND_SPECS.map((refund) => [refund.key, refund]));
  const applicationKeys = new Set([
    ...APPROVED_APPLICATION_SPECS.map((spec) => spec.key),
    ...Object.values(PENDING_APPLICATION_SPECS).map((spec) => spec.key),
  ]);

  const typeCounts = new Map<string, number>();
  const relatedKindCounts = new Map<string, number>();
  let readCount = 0;

  for (const notice of NOTIFICATION_SPECS) {
    assertSpec(
      userKeys.has(notice.recipientKey),
      `notification ${notice.key} references unknown recipient ${notice.recipientKey}`
    );
    assertSpec(
      ["seller_application", "listing_moderation", "order", "payment"].includes(
        notice.type
      ),
      `notification ${notice.key} has an invalid type`
    );
    assertSpec(
      notice.title.trim().length >= 1 && notice.title.trim().length <= 140,
      `notification ${notice.key} title length is invalid`
    );
    assertSpec(
      notice.message.trim().length >= 1 && notice.message.trim().length <= 500,
      `notification ${notice.key} message length is invalid`
    );
    assertSpec(
      Number.isInteger(notice.createdDaysAgo) && notice.createdDaysAgo >= 0,
      `notification ${notice.key} has invalid createdDaysAgo`
    );
    assertSpec(
      Number.isInteger(notice.createdHour) &&
        notice.createdHour >= 0 &&
        notice.createdHour <= 23,
      `notification ${notice.key} has invalid createdHour`
    );
    if (notice.isRead) {
      readCount += 1;
      assertSpec(
        notice.createdDaysAgo >= 1,
        `read notification ${notice.key} must be from a previous day`
      );
    }

    typeCounts.set(notice.type, (typeCounts.get(notice.type) ?? 0) + 1);
    relatedKindCounts.set(
      notice.relatedKind,
      (relatedKindCounts.get(notice.relatedKind) ?? 0) + 1
    );

    if (notice.type === "seller_application") {
      assertSpec(
        notice.relatedKind === "sellerApplication" &&
          notice.relatedKey !== null &&
          applicationKeys.has(notice.relatedKey),
        `notification ${notice.key} must reference an existing seller application`
      );
      assertSpec(
        notice.title === "Seller application approved" &&
          notice.relatedKey === `${notice.recipientKey}:approved`,
        `notification ${notice.key} must describe the recipient's approved application`
      );
    } else if (notice.type === "listing_moderation") {
      assertSpec(
        notice.relatedKind === "listing" && notice.relatedKey !== null,
        `notification ${notice.key} must reference a listing`
      );
      const listing = notice.relatedKey
        ? listingByKey.get(notice.relatedKey)
        : undefined;
      assertSpec(Boolean(listing), `notification ${notice.key} listing is missing`);
      if (listing) {
        assertSpec(
          listing.sellerKey === notice.recipientKey,
          `notification ${notice.key} must go to the listing seller`
        );
        assertSpec(
          listing.status === "approved" || listing.status === "rejected",
          `notification ${notice.key} needs an approved or rejected listing`
        );
        assertSpec(
          notice.createdDaysAgo === getListingReviewDaysAgo(listing),
          `notification ${notice.key} must use the listing moderation date`
        );
        assertSpec(
          notice.title ===
            (listing.status === "approved"
              ? "Listing approved"
              : "Listing rejected"),
          `notification ${notice.key} title must match listing status`
        );
      }
    } else if (notice.relatedKind === "refundRequest") {
      const refund = notice.relatedKey
        ? refundByKey.get(notice.relatedKey)
        : undefined;
      assertSpec(Boolean(refund), `notification ${notice.key} refund is missing`);
      if (refund) {
        const order = orderByKey.get(refund.orderKey);
        assertSpec(Boolean(order), `notification ${notice.key} order is missing`);
        if (notice.recipientKey === "admin") {
          assertSpec(
            notice.title === "New refund request",
            `admin notification ${notice.key} title is invalid`
          );
          assertSpec(
            notice.createdDaysAgo === refund.createdDaysAgo,
            `admin notification ${notice.key} must match refund creation date`
          );
        } else {
          assertSpec(
            order?.buyerKey === notice.recipientKey,
            `buyer refund notification ${notice.key} must go to the buyer`
          );
          const expectedTitle =
            refund.status === "pending"
              ? "Refund request submitted"
              : refund.status === "approved"
                ? "Refund request approved"
                : "Refund request rejected";
          assertSpec(
            notice.title === expectedTitle,
            `buyer refund notification ${notice.key} title is invalid`
          );
        }
      }
    } else if (notice.relatedKind === "order") {
      const order = notice.relatedKey
        ? orderByKey.get(notice.relatedKey)
        : undefined;
      assertSpec(Boolean(order), `notification ${notice.key} order is missing`);
      if (order) {
        assertSpec(
          notice.recipientKey === order.buyerKey ||
            notice.recipientKey === order.sellerKey,
          `order notification ${notice.key} must go to a participant`
        );
        assertSpec(
          (notice.type === "payment") ===
            (notice.recipientKey === order.buyerKey &&
              notice.title !== "Order shipped"),
          `payment/order notification ${notice.key} type does not match its recipient`
        );
      }
    } else {
      assertSpec(false, `notification ${notice.key} has an invalid relatedKind`);
    }
  }

  assertSpec(typeCounts.get("listing_moderation") === 6, "expected 6 listing moderation notifications");
  assertSpec(typeCounts.get("seller_application") === 4, "expected 4 seller application notifications");
  assertSpec(typeCounts.get("order") === 12, "expected 12 order notifications");
  assertSpec(typeCounts.get("payment") === 16, "expected 16 payment notifications");
  assertSpec(relatedKindCounts.get("order") === 16, "expected 16 order-linked notifications");
  assertSpec(relatedKindCounts.get("refundRequest") === 12, "expected 12 refund-linked notifications");
  assertSpec(readCount > 0 && readCount < NOTIFICATION_SPECS.length, "notifications must mix read and unread states");
}

export function validateSeedSpecsInMemory(): void {
  const { allUsers, approvedSellerKeys, buyerKeys } = validateUsers();
  validateApplications(allUsers, approvedSellerKeys);
  validateCategories();
  const listingByKey = validateListings(approvedSellerKeys, buyerKeys);
  validateOrdersAndPayments(listingByKey, buyerKeys, approvedSellerKeys);
  validateRefunds();
  validateReviewsAndWishlists(listingByKey, buyerKeys);
  validateNotifications(allUsers, listingByKey);
}
