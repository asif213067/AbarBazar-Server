import { Router } from "express";
import { requireAuth } from "../../middlewares/auth.middleware.js";
import { validateRequest } from "../../middlewares/validation.middleware.js";
import {
  deleteNotificationHandler,
  getMyNotificationsHandler,
  markAllReadHandler,
  markReadHandler,
} from "./notification.controller.js";
import {
  listNotificationsQuerySchema,
  notificationIdParamsSchema,
} from "./notification.validation.js";

const router = Router();

router.use(requireAuth);

router.get(
  "/",
  validateRequest({ query: listNotificationsQuerySchema }),
  getMyNotificationsHandler
);

router.patch("/read-all", markAllReadHandler);

router.patch(
  "/:id/read",
  validateRequest({ params: notificationIdParamsSchema }),
  markReadHandler
);

router.delete(
  "/:id",
  validateRequest({ params: notificationIdParamsSchema }),
  deleteNotificationHandler
);

export const notificationRoutes = router;
