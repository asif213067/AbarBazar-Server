import type { PaginationMeta } from "../../utils/sendResponse.js";
import type { NotificationType } from "./notification.model.js";

export interface NotificationDTO {
  id: string;
  userId: string;
  type: NotificationType;
  title: string;
  message: string;
  relatedId: string | null;
  relatedType: string | null;
  isRead: boolean;
  readAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface CreateNotificationInput {
  userId: string;
  type: NotificationType;
  title: string;
  message: string;
  relatedId?: string | null | undefined;
  relatedType?: string | null | undefined;
}

export interface ListNotificationsQuery {
  page: number;
  limit: number;
  isRead?: boolean | undefined;
}

export interface PaginatedNotificationsResult {
  notifications: NotificationDTO[];
  unreadCount: number;
  meta: PaginationMeta;
}
