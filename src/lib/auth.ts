import { betterAuth } from "better-auth";
import { APIError, createAuthMiddleware } from "better-auth/api";
import { mongodbAdapter } from "@better-auth/mongo-adapter";
import { jwt } from "better-auth/plugins";
import { env } from "../config/env.js";
import { connectDatabase, getDb, getMongoClient } from "../config/db.js";

const isProduction = env.NODE_ENV === "production";

export function validatePasswordPolicy(password: unknown): string | null {
  if (typeof password !== "string" || password.length === 0) {
    return "Password is required";
  }
  if (password.length < 6) {
    return "Password must be at least 6 characters";
  }
  if (!/[A-Z]/.test(password)) {
    return "Password must include at least one uppercase letter";
  }
  if (!/[a-z]/.test(password)) {
    return "Password must include at least one lowercase letter";
  }
  return null;
}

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
      minPasswordLength: 6,
    },
    hooks: {
      before: createAuthMiddleware(async (ctx) => {
        if (ctx.path === "/sign-up/email") {
          const body =
            ctx.body && typeof ctx.body === "object"
              ? (ctx.body as Record<string, unknown>)
              : undefined;
          const passwordError = validatePasswordPolicy(body?.password);
          if (passwordError) {
            throw new APIError("BAD_REQUEST", { message: passwordError });
          }

          if (body) {
            delete body.role;
            delete body.sellerStatus;
            delete body.isBanned;
          }
        }

        if (
          ctx.path === "/change-password" ||
          ctx.path === "/reset-password"
        ) {
          const body =
            ctx.body && typeof ctx.body === "object"
              ? (ctx.body as Record<string, unknown>)
              : undefined;
          const passwordError = validatePasswordPolicy(body?.newPassword);
          if (passwordError) {
            throw new APIError("BAD_REQUEST", { message: passwordError });
          }
        }
      }),
    },
    user: {
      additionalFields: {
        role: {
          type: "string",
          required: false,
          defaultValue: "user",
          input: false,
        },
        sellerStatus: {
          type: "string",
          required: false,
          input: false,
        },
        isBanned: {
          type: "boolean",
          required: false,
          defaultValue: false,
          input: false,
        },
        profileImage: {
          type: "string",
          required: false,
          input: true,
        },
        phone: {
          type: "string",
          required: false,
          input: true,
        },
        address: {
          type: "string",
          required: false,
          input: true,
        },
        businessName: {
          type: "string",
          required: false,
          input: false,
        },
        businessDescription: {
          type: "string",
          required: false,
          input: false,
        },
      },
    },
    socialProviders: {
      google: {
        clientId: env.GOOGLE_CLIENT_ID,
        clientSecret: env.GOOGLE_CLIENT_SECRET,
      },
    },
    plugins: [
      jwt({
        jwt: {
          issuer: env.BETTER_AUTH_URL,
          audience: env.BETTER_AUTH_URL,
          expirationTime: "1h",
          definePayload: ({ user }) => ({
            email: user.email,
            role: typeof user.role === "string" ? user.role : "user",
          }),
        },
      }),
    ],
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
