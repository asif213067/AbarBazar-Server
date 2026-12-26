import { Types } from "mongoose";
import { AppError } from "../../utils/AppError.js";
import { Notification, type INotification } from "./notification.model.js";
import type {
  CreateNotificationInput,
  ListNotificationsQuery,
  NotificationDTO,
  PaginatedNotificationsResult,
} from "./notification.types.js";

function toNotificationDTO(
  doc: INotification & { _id: Types.ObjectId }
): NotificationDTO {
  return {
    id: doc._id.toString(),
    userId: doc.userId.toString(),
    type: doc.type,
    title: doc.title,
    message: doc.message,
    relatedId: doc.relatedId ? doc.relatedId.toString() : null,
    relatedType: doc.relatedType ?? null,
    isRead: doc.isRead,
    readAt: doc.readAt ?? null,
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
  };
}

export async function createNotificationSafe(
  input: CreateNotificationInput
): Promise<void> {
  if (!Types.ObjectId.isValid(input.userId)) {
    return;
  }

  try {
    await Notification.create({
      userId: new Types.ObjectId(input.userId),
      type: input.type,
      title: input.title,
      message: input.message,
      relatedId:
        input.relatedId && Types.ObjectId.isValid(input.relatedId)
          ? new Types.ObjectId(input.relatedId)
          : null,
      relatedType: input.relatedType ?? null,
      isRead: false,
      readAt: null,
    });
  } catch (error) {
    console.error("Failed to create notification:", error);
  }
}

export async function listMyNotifications(
  userId: string,
  query: ListNotificationsQuery
): Promise<PaginatedNotificationsResult> {
  const userObjectId = new Types.ObjectId(userId);
  const filter: Record<string, unknown> = { userId: userObjectId };

  if (query.isRead !== undefined) {
    filter.isRead = query.isRead;
  }

  const skip = (query.page - 1) * query.limit;

  const [docs, total, unreadCount] = await Promise.all([
    Notification.find(filter)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(query.limit)
      .lean(),
    Notification.countDocuments(filter),
    Notification.countDocuments({ userId: userObjectId, isRead: false }),
  ]);

  return {
    notifications: docs.map((doc) => toNotificationDTO(doc)),
    unreadCount,
    meta: {
      page: query.page,
      limit: query.limit,
      total,
      totalPages: total === 0 ? 0 : Math.ceil(total / query.limit),
    },
  };
}

export async function markNotificationAsRead(
  notificationId: string,
  userId: string
): Promise<NotificationDTO> {
  if (!Types.ObjectId.isValid(notificationId)) {
    throw new AppError(400, "Invalid notification ID");
  }

  const updated = await Notification.findOneAndUpdate(
    {
      _id: new Types.ObjectId(notificationId),
      userId: new Types.ObjectId(userId),
    },
    {
      $set: {
        isRead: true,
        readAt: new Date(),
      },
    },
    { returnDocument: "after" }
  ).lean();

  if (!updated) {
    throw new AppError(404, "Notification not found");
  }

  return toNotificationDTO(updated);
}

export async function markAllNotificationsAsRead(
  userId: string
): Promise<{ modifiedCount: number }> {
  const result = await Notification.updateMany(
    {
      userId: new Types.ObjectId(userId),
      isRead: false,
    },
    {
      $set: {
        isRead: true,
        readAt: new Date(),
      },
    }
  );

  return { modifiedCount: result.modifiedCount };
}

export async function deleteMyNotification(
  notificationId: string,
  userId: string
): Promise<{ id: string }> {
  if (!Types.ObjectId.isValid(notificationId)) {
    throw new AppError(400, "Invalid notification ID");
  }

  const deleted = await Notification.findOneAndDelete({
    _id: new Types.ObjectId(notificationId),
    userId: new Types.ObjectId(userId),
  }).lean();

  if (!deleted) {
    throw new AppError(404, "Notification not found");
  }

  return { id: deleted._id.toString() };
}
