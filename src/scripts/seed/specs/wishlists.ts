import type { SeedWishlistSpec } from "../types.js";

export const WISHLIST_SPECS: SeedWishlistSpec[] = [
  // Legacy wishlist entries retained from the original seed.
  { userKey: "buyer_nusrat", listingKey: "thinkpad", addedDaysAgo: 12 },
  { userKey: "buyer_nusrat", listingKey: "chair", addedDaysAgo: 9 },
  { userKey: "buyer_arif", listingKey: "bicycle", addedDaysAgo: 10 },
  { userKey: "buyer_arif", listingKey: "books_bundle", addedDaysAgo: 7 },
  // New entries, all targeting currently available listings.
  { userKey: "buyer_nusrat", listingKey: "iphone13", addedDaysAgo: 4 },
  { userKey: "buyer_nusrat", listingKey: "smart_tv", addedDaysAgo: 2 },
  { userKey: "buyer_arif", listingKey: "elitebook", addedDaysAgo: 3 },
  { userKey: "buyer_arif", listingKey: "headphones", addedDaysAgo: 5 },
  { userKey: "buyer_samira", listingKey: "oneplus8", addedDaysAgo: 2 },
  { userKey: "buyer_samira", listingKey: "elitebook", addedDaysAgo: 1 },
  { userKey: "buyer_samira", listingKey: "badminton_set", addedDaysAgo: 1 },
  { userKey: "buyer_samira", listingKey: "watch", addedDaysAgo: 6 },
  { userKey: "buyer_mehedi", listingKey: "thinkpad", addedDaysAgo: 5 },
  { userKey: "buyer_mehedi", listingKey: "iphone13", addedDaysAgo: 3 },
  { userKey: "buyer_mehedi", listingKey: "bicycle", addedDaysAgo: 4 },
  { userKey: "buyer_mehedi", listingKey: "smart_tv", addedDaysAgo: 1 },
  { userKey: "buyer_tasnim", listingKey: "desk", addedDaysAgo: 7 },
  { userKey: "buyer_tasnim", listingKey: "books_bundle", addedDaysAgo: 6 },
  { userKey: "buyer_tasnim", listingKey: "oneplus8", addedDaysAgo: 1 },
  { userKey: "buyer_tasnim", listingKey: "headphones", addedDaysAgo: 4 },
  { userKey: "buyer_rezaul", listingKey: "chair", addedDaysAgo: 5 },
  { userKey: "buyer_rezaul", listingKey: "badminton_set", addedDaysAgo: 1 },
  { userKey: "buyer_rezaul", listingKey: "watch", addedDaysAgo: 7 },
  { userKey: "buyer_rezaul", listingKey: "elitebook", addedDaysAgo: 2 },
];
