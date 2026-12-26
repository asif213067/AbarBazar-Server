import type { RequestHandler } from "express";
import { fromNodeHeaders } from "better-auth/node";
import { createLocalJWKSet, jwtVerify, type JSONWebKeySet } from "jose";
import { env } from "../config/env.js";
import { getAuth } from "../lib/auth.js";
import { AppError } from "../utils/AppError.js";
import { getUserById } from "../modules/users/user.service.js";

function extractBearerToken(authorizationHeader: string | undefined): string | null {
  if (!authorizationHeader) {
    return null;
  }

  const [scheme, token] = authorizationHeader.trim().split(/\s+/);
  if (!scheme || scheme.toLowerCase() !== "bearer" || !token) {
    return "";
  }

  return token;
}

async function verifyBetterAuthJwt(
  token: string
): Promise<{ userId: string; expiresAt: Date }> {
  const auth = getAuth();
  const jwks = (await auth.api.getJwks()) as JSONWebKeySet;

  if (!jwks || !Array.isArray(jwks.keys) || jwks.keys.length === 0) {
    throw new AppError(401, "Invalid or unverifiable authentication token");
  }

  const localJwks = createLocalJWKSet(jwks);

  const { payload } = await jwtVerify(token, localJwks, {
    issuer: env.BETTER_AUTH_URL,
    audience: env.BETTER_AUTH_URL,
  });

  if (typeof payload.sub !== "string" || payload.sub.length === 0) {
    throw new AppError(401, "Invalid authentication token subject");
  }

  const expiresAt =
    typeof payload.exp === "number"
      ? new Date(payload.exp * 1000)
      : new Date();

  return {
    userId: payload.sub,
    expiresAt,
  };
}

export const requireAuth: RequestHandler = async (req, _res, next) => {
  try {
    const authHeader = req.headers.authorization;

    // 1. Bearer JWT verification path (never falls back to cookies if header is present).
    if (authHeader !== undefined) {
      const token = extractBearerToken(authHeader);
      if (!token) {
        next(new AppError(401, "Invalid Authorization header format"));
        return;
      }

      let verified: { userId: string; expiresAt: Date };
      try {
        verified = await verifyBetterAuthJwt(token);
      } catch {
        next(new AppError(401, "Invalid or expired authentication token"));
        return;
      }

      const freshUser = await getUserById(verified.userId);
      if (!freshUser) {
        next(new AppError(401, "Authenticated user account no longer exists"));
        return;
      }

      req.user = freshUser;
      req.session = {
        id: "jwt",
        userId: verified.userId,
        expiresAt: verified.expiresAt,
      };

      next();
      return;
    }

    // 2. Better Auth session cookie path.
    const auth = getAuth();
    const sessionData = await auth.api.getSession({
      headers: fromNodeHeaders(req.headers),
    });

    if (!sessionData || !sessionData.user?.id || !sessionData.session?.id) {
      next(new AppError(401, "Authentication required"));
      return;
    }

    const freshUser = await getUserById(sessionData.user.id);

    if (!freshUser) {
      next(new AppError(401, "Authenticated user account no longer exists"));
      return;
    }

    req.user = freshUser;
    req.session = {
      id: sessionData.session.id,
      userId: sessionData.session.userId,
      expiresAt: sessionData.session.expiresAt,
    };

    next();
  } catch (error) {
    next(error);
  }
};
