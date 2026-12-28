import { disconnectDatabase, getDb } from "../config/db.js";
import { env } from "../config/env.js";
import { USER_COLLECTION } from "../constants/user.js";
import {
  FALLBACK_APPLICANT_USER,
  INITIAL_USERS,
} from "./seed/specs/users.js";
import type { SeedRunResult } from "./seed/types.js";

function getSeedPassword(): string {
  const password = process.env.DEMO_USER_PASSWORD?.trim();
  if (!password || password.length < 8) {
    throw new Error(
      "DEMO_USER_PASSWORD is missing or shorter than 8 characters. Set DEMO_USER_PASSWORD in your backend .env before running the seed script."
    );
  }

  return password;
}

async function printSummary(result: SeedRunResult): Promise<void> {
  console.log("\nMarketplace seed completed successfully.");
  console.log(`Target database: "${env.MONGODB_NAME}" (NODE_ENV=${env.NODE_ENV})`);
  console.log("Created in this run:");
  console.log(`  - users: ${result.created.users}`);
  console.log(`  - sellerApplications: ${result.created.sellerApplications}`);
  console.log(`  - categories: ${result.created.categories}`);
  console.log(`  - listings: ${result.created.listings}`);
  console.log(`  - orders: ${result.created.orders}`);
  console.log(`  - payments: ${result.created.payments}`);
  console.log(`  - refunds: ${result.created.refunds}`);
  console.log(`  - reviews: ${result.created.reviews}`);
  console.log(`  - wishlists: ${result.created.wishlists}`);
  console.log(`  - notifications: ${result.created.notifications}`);
  const fallbackNote =
    result.pendingApplicantKey === FALLBACK_APPLICANT_USER.key
      ? ` (fallback applicant used${result.fallbackApplicantCreated ? "; created in this run" : "; already existed"})`
      : "";
  console.log(
    `  - pendingApplicantKey: ${result.pendingApplicantKey}${fallbackNote}`
  );

  const skippedCategories: Array<[string, string[]]> = [
    ["orders", result.skipped.orders],
    ["payments", result.skipped.payments],
    ["wishlists", result.skipped.wishlists],
    ["notifications", result.skipped.notifications],
  ];
  const totalSkipped = skippedCategories.reduce(
    (sum, [, keys]) => sum + keys.length,
    0
  );
  if (totalSkipped > 0) {
    console.log(
      "\nSkipped due to conflicts with pre-existing data (not created; existing data preserved):"
    );
    for (const [label, keys] of skippedCategories) {
      if (keys.length > 0) {
        console.log(`  - ${label} (${keys.length}): ${keys.join(", ")}`);
      }
    }
  }

  if (result.warnings.length > 0) {
    console.log(`\nValidation warnings (${result.warnings.length}):`);
    for (const warning of result.warnings) {
      console.log(`  - ${warning}`);
    }
  } else {
    console.log("\nValidation warnings: none");
  }

  console.log(
    "\nSeeded account emails (actual current roles/statuses; existing accounts are never modified; password read from DEMO_USER_PASSWORD — not printed):"
  );
  const accounts =
    result.pendingApplicantKey === FALLBACK_APPLICANT_USER.key
      ? [...INITIAL_USERS, FALLBACK_APPLICANT_USER]
      : INITIAL_USERS;
  const usersCollection = getDb().collection(USER_COLLECTION);
  for (const account of accounts) {
    const actual = await usersCollection.findOne(
      { email: account.email },
      { projection: { role: 1, sellerStatus: 1 } }
    );
    if (!actual) {
      console.log(`  - ${account.email} [not found]`);
      continue;
    }
    console.log(
      `  - ${account.email} [role=${String(actual.role)}${actual.sellerStatus ? `, sellerStatus=${String(actual.sellerStatus)}` : ""}]`
    );
  }
}

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const unknownArgs = args.filter((arg) => arg !== "--preflight");
  if (unknownArgs.length > 0) {
    throw new Error(
      `Unknown argument(s): ${unknownArgs.join(", ")}. Usage: npm run seed [-- --preflight]`
    );
  }

  if (args.includes("--preflight")) {
    // Preflight path uses raw MongoDB reads only; runner/models are not loaded.
    const { runPreflight } = await import("./seed/preflight.js");
    await runPreflight();
    return;
  }

  const seedPassword = getSeedPassword();
  const { initAuth } = await import("../lib/auth.js");
  const { runSeed } = await import("./seed/runner.js");

  const auth = await initAuth();
  console.log(
    `Starting idempotent marketplace seed on database "${env.MONGODB_NAME}"...`
  );
  const result = await runSeed({ auth, seedPassword });
  await printSummary(result);
}

main()
  .catch((error: unknown) => {
    console.error(
      "Marketplace seed failed:",
      error instanceof Error ? error.message : String(error)
    );
    process.exitCode = 1;
  })
  .finally(async () => {
    await disconnectDatabase();
  });
