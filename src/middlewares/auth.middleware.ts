import type { RequestHandler } from "express";
import { fromNodeHeaders } from "better-auth/node";
import { getAuth } from "../lib/auth.js";
import { AppError } from "../utils/AppError.js";
import { getUserById } from "../modules/users/user.service.js";

export const requireAuth: RequestHandler = async (req, _res, next) => {
  try {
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
