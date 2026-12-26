import { betterAuth } from "better-auth";
import { mongodbAdapter } from "@better-auth/mongo-adapter";
import { env } from "../config/env.js";
import { connectDatabase, getDb, getMongoClient } from "../config/db.js";

const isProduction = env.NODE_ENV === "production";

function createAuth() {
  const client = getMongoClient();
  const db = getDb();

  return betterAuth({
    database: mongodbAdapter(db, {
      client,
    }),
    baseURL: env.BETTER_AUTH_URL,
    secret: env.BETTER_AUTH_SECRET,
    trustedOrigins: [env.CLIENT_URL],
    emailAndPassword: {
      enabled: true,
    },
    socialProviders: {
      google: {
        clientId: env.GOOGLE_CLIENT_ID,
        clientSecret: env.GOOGLE_CLIENT_SECRET,
      },
    },
    advanced: {
      useSecureCookies: isProduction,
      defaultCookieAttributes: {
        httpOnly: true,
        secure: isProduction,
        sameSite: isProduction ? "none" : "lax",
        path: "/",
      },
    },
  });
}

export type Auth = ReturnType<typeof createAuth>;

let authInstance: Auth | null = null;

export function getAuth(): Auth {
  if (!authInstance) {
    authInstance = createAuth();
  }

  return authInstance;
}

export async function initAuth(): Promise<Auth> {
  await connectDatabase();
  return getAuth();
}
