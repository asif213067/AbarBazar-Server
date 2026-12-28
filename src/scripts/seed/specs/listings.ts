import type { SeedListingSpec } from "../types.js";
import { LEGACY_LISTING_SPECS } from "./listings-legacy.js";
import { NEW_AVAILABLE_AND_PENDING_LISTINGS } from "./listings-new-available-pending.js";
import { NEW_REJECTED_LISTINGS } from "./listings-new-rejected.js";
import { NEW_SOLD_LISTINGS_PART_1 } from "./listings-new-sold-part1.js";
import { NEW_SOLD_LISTINGS_PART_2 } from "./listings-new-sold-part2.js";

export const LISTING_SPECS: SeedListingSpec[] = [
  ...LEGACY_LISTING_SPECS,
  ...NEW_AVAILABLE_AND_PENDING_LISTINGS,
  ...NEW_REJECTED_LISTINGS,
  ...NEW_SOLD_LISTINGS_PART_1,
  ...NEW_SOLD_LISTINGS_PART_2,
];

const listingSpecsByKey = new Map<string, SeedListingSpec>(
  LISTING_SPECS.map((listing) => [listing.key, listing])
);

export function getListingSpec(key: string): SeedListingSpec {
  const spec = listingSpecsByKey.get(key);
  if (!spec) {
    throw new Error(`Missing listing spec for key "${key}"`);
  }
  return spec;
}
