import { createHash } from "node:crypto";
import { Types } from "mongoose";
import type {
  SeedListingSpec,
  SeedNotificationSpec,
  SeedRunState,
} from "./types.js";

const SEED_HASH_PREFIX = "abarbazar-demo-seed-v2";

export function seedObjectId(namespace: string, key: string): Types.ObjectId {
  const digest = createHash("sha256")
    .update(`${SEED_HASH_PREFIX}:${namespace}:${key}`)
    .digest("hex")
    .slice(0, 24);

  return new Types.ObjectId(digest);
}

const HOUR_MS = 60 * 60 * 1000;
const MINUTE_MS = 60 * 1000;

/**
 * Maps a "daysAgo at hour:minute" seed marker to a deterministic past Date.
 * Offsets are computed from the reference timestamp so the result is always
 * strictly before `referenceNow` (including daysAgo = 0), while preserving
 * ordering: larger daysAgo is earlier, and within a day a larger hour is later.
 */
export function atDaysAgo(
  referenceNow: Date,
  daysAgo: number,
  hour = 10,
  minute = 0
): Date {
  const offsetMs =
    daysAgo * 24 * HOUR_MS + (24 - hour) * HOUR_MS - minute * MINUTE_MS;
  return new Date(referenceNow.getTime() - offsetMs);
}

export function plusHours(value: Date, hours: number): Date {
  return new Date(value.getTime() + hours * 60 * 60 * 1000);
}

export function formatBDT(amount: number): string {
  return `BDT ${amount.toFixed(2)}`;
}

export function sameId(left: unknown, right: unknown): boolean {
  return String(left) === String(right);
}

export function mustNotBeNull<T>(
  value: T | null | undefined,
  label: string
): T {
  if (value === null || value === undefined) {
    throw new Error(`Expected ${label} to be present`);
  }
  return value;
}

export function isListingAvailableForWishlist(
  listing: SeedListingSpec
): boolean {
  return listing.status === "approved" || listing.status === "active";
}

export function getListingReviewDaysAgo(listing: SeedListingSpec): number {
  return Math.max(listing.listedDaysAgo - 1, 0);
}

export interface ResolvedNotificationRelated {
  relatedId: Types.ObjectId | null;
  relatedType: string | null;
}

export function resolveNotificationRelated(
  spec: SeedNotificationSpec,
  state: SeedRunState
): ResolvedNotificationRelated {
  if (spec.relatedKind === "none") {
    return { relatedId: null, relatedType: null };
  }

  const relatedKey = mustNotBeNull(
    spec.relatedKey,
    `notification ${spec.key} relatedKey`
  );

  if (spec.relatedKind === "order") {
    return {
      relatedId: mustNotBeNull(
        state.orders.get(relatedKey),
        `order ${relatedKey} for notification ${spec.key}`
      ).id,
      relatedType: "order",
    };
  }

  if (spec.relatedKind === "listing") {
    return {
      relatedId: mustNotBeNull(
        state.listings.get(relatedKey),
        `listing ${relatedKey} for notification ${spec.key}`
      ).id,
      relatedType: "listing",
    };
  }

  if (spec.relatedKind === "refundRequest") {
    return {
      relatedId: mustNotBeNull(
        state.refunds.get(relatedKey),
        `refund ${relatedKey} for notification ${spec.key}`
      ).id,
      relatedType: "refundRequest",
    };
  }

  return {
    relatedId: mustNotBeNull(
      state.sellerApplications.get(relatedKey),
      `seller application ${relatedKey} for notification ${spec.key}`
    ).id,
    relatedType: "sellerApplication",
  };
}

export function createSeedRunState(): SeedRunState {
  return {
    users: new Map(),
    sellerApplications: new Map(),
    categories: new Map(),
    listings: new Map(),
    orders: new Map(),
    payments: new Map(),
    refunds: new Map(),
    reviews: new Map(),
    wishlists: new Map(),
    notifications: new Map(),
  };
}
