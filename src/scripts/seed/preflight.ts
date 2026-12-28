import { connectDatabase, getDb } from "../../config/db.js";
import { env } from "../../config/env.js";
import { USER_COLLECTION } from "../../constants/user.js";

const PREFLIGHT_COLLECTIONS = [
  USER_COLLECTION,
  "session",
  "account",
  "sellerApplications",
  "categories",
  "listings",
  "orders",
  "payments",
  "refund_requests",
  "reviews",
  "wishlists",
  "notifications",
];

const DEMO_ADMIN_EMAIL = "admin@abarbazar.com";

/**
 * Prints host information without credentials, database path, or query string.
 */
function sanitizeMongoHost(connectionString: string): string {
  const withoutScheme = connectionString.replace(/^mongodb(\+srv)?:\/\//i, "");
  const atIndex = withoutScheme.lastIndexOf("@");
  const afterCredentials =
    atIndex >= 0 ? withoutScheme.slice(atIndex + 1) : withoutScheme;
  const hostPart = afterCredentials.split(/[/?]/)[0] ?? "";
  return hostPart.length > 0 ? hostPart : "(unknown host)";
}

export async function runPreflight(): Promise<void> {
  console.log("AbarBazar seed preflight (read-only — no data will be written)");
  console.log(`NODE_ENV: ${env.NODE_ENV}`);
  console.log(`MONGODB_NAME: ${env.MONGODB_NAME}`);
  console.log(`Mongo host: ${sanitizeMongoHost(env.MONGODB_CLIENT)}`);

  await connectDatabase();
  const db = getDb();

  const listedCollections = await db.listCollections({}, { nameOnly: true }).toArray();
  const existingNames = listedCollections
    .map((entry) => String(entry.name))
    .filter((name) => !name.startsWith("system."));
  const collectionNames = Array.from(
    new Set([...PREFLIGHT_COLLECTIONS, ...existingNames])
  ).sort();

  console.log("\nCurrent collection counts:");
  for (const name of collectionNames) {
    const count = await db.collection(name).countDocuments({});
    console.log(`  - ${name}: ${count}`);
  }

  const admin = await db.collection(USER_COLLECTION).findOne(
    { email: DEMO_ADMIN_EMAIL },
    {
      projection: {
        name: 1,
        email: 1,
        role: 1,
        sellerStatus: 1,
      },
    }
  );

  console.log(`\nExpected demo admin (${DEMO_ADMIN_EMAIL}):`);
  if (!admin) {
    console.log("  NOT FOUND — the seed would create the demo admin account.");
  } else {
    console.log(
      `  FOUND — name="${String(admin.name ?? "")}", role="${String(admin.role ?? "")}", sellerStatus=${admin.sellerStatus == null ? "null" : `"${String(admin.sellerStatus)}"`}`
    );
    if (admin.role !== "admin") {
      console.log(
        `  WARNING — expected role "admin", found "${String(admin.role ?? "")}". Existing accounts are never overwritten.`
      );
    }
  }

  console.log(
    "\nNo changes were made. Confirm this is the intended development/demo database before running: npm run seed"
  );
}
