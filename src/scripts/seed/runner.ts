import type { Auth } from "../../lib/auth.js";
import { createSeedRunState } from "./helpers.js";
import { seedApplications } from "./stages/applications.js";
import { seedCategories } from "./stages/categories.js";
import { seedListings } from "./stages/listings.js";
import { seedNotifications } from "./stages/notifications.js";
import { seedOrders } from "./stages/orders.js";
import { seedPayments } from "./stages/payments.js";
import { seedRefunds } from "./stages/refunds.js";
import { seedReviews } from "./stages/reviews.js";
import { seedUsers } from "./stages/users.js";
import { seedWishlists } from "./stages/wishlists.js";
import type { SeedRunResult } from "./types.js";
import { validateSeedSpecsInMemory } from "./validateSpecs.js";
import { validateSeededDatabase } from "./validateDatabase.js";

export interface RunSeedOptions {
  auth: Auth;
  seedPassword: string;
  referenceNow?: Date;
}

export async function runSeed(options: RunSeedOptions): Promise<SeedRunResult> {
  const referenceNow = options.referenceNow ?? new Date();

  // Validate all seed specifications in memory before touching the database.
  validateSeedSpecsInMemory();

  const state = createSeedRunState();

  const usersResult = await seedUsers({
    auth: options.auth,
    seedPassword: options.seedPassword,
    state,
  });

  const result: SeedRunResult = {
    created: {
      users: usersResult.created,
      sellerApplications: 0,
      categories: 0,
      listings: 0,
      orders: 0,
      payments: 0,
      refunds: 0,
      reviews: 0,
      wishlists: 0,
      notifications: 0,
    },
    pendingApplicantKey: usersResult.pendingApplicantKey,
    fallbackApplicantCreated: usersResult.fallbackApplicantCreated,
    warnings: [...usersResult.warnings],
    skipped: {
      orders: [],
      payments: [],
      wishlists: [],
      notifications: [],
    },
  };

  result.created.sellerApplications = await seedApplications(
    state,
    usersResult.pendingApplicantKey,
    referenceNow
  );
  result.created.categories = await seedCategories(state, referenceNow);
  result.created.listings = await seedListings(state, referenceNow);

  const ordersResult = await seedOrders(state, referenceNow);
  result.created.orders = ordersResult.created;
  result.warnings.push(...ordersResult.warnings);
  result.skipped.orders = ordersResult.skippedKeys;

  const paymentsResult = await seedPayments(state, referenceNow);
  result.created.payments = paymentsResult.created;
  result.warnings.push(...paymentsResult.warnings);
  result.skipped.payments = paymentsResult.skippedKeys;

  result.created.refunds = await seedRefunds(state, referenceNow);
  result.created.reviews = await seedReviews(state, referenceNow);

  const wishlistsResult = await seedWishlists(state, referenceNow);
  result.created.wishlists = wishlistsResult.created;
  result.warnings.push(...wishlistsResult.warnings);
  result.skipped.wishlists = wishlistsResult.skippedKeys;

  const notificationsResult = await seedNotifications(state, referenceNow);
  result.created.notifications = notificationsResult.created;
  result.warnings.push(...notificationsResult.warnings);
  result.skipped.notifications = notificationsResult.skippedKeys;

  // Strict validation for documents created in this run; warnings for any
  // pre-existing documents that differ because they were modified externally.
  await validateSeededDatabase(state, result, referenceNow);

  return result;
}
