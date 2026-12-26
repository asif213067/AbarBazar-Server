import { Schema, model, type Types } from "mongoose";

export const NOTIFICATION_TYPES = [
  "seller_application",
  "listing_moderation",
  "order",
  "payment",
] as const;
export type NotificationType = (typeof NOTIFICATION_TYPES)[number];

export interface INotification {
  userId: Types.ObjectId;
  type: NotificationType;
  title: string;
  message: string;
  relatedId: Types.ObjectId | null;
  relatedType: string | null;
  isRead: boolean;
  readAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

const notificationSchema = new Schema<INotification>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      required: true,
    },
    type: {
      type: String,
      enum: NOTIFICATION_TYPES,
      required: true,
    },
    title: {
      type: String,
      required: true,
      trim: true,
      maxlength: 140,
    },
    message: {
      type: String,
      required: true,
      trim: true,
      maxlength: 500,
    },
    relatedId: {
      type: Schema.Types.ObjectId,
      default: null,
    },
    relatedType: {
      type: String,
      trim: true,
      maxlength: 50,
      default: null,
    },
    isRead: {
      type: Boolean,
      default: false,
      required: true,
    },
    readAt: {
      type: Date,
      default: null,
    },
  },
  {
    collection: "notifications",
    timestamps: true,
    versionKey: false,
  }
);

notificationSchema.index(
  { userId: 1, createdAt: -1 },
  { name: "notifications_user_createdAt_idx" }
);
notificationSchema.index(
  { userId: 1, isRead: 1, createdAt: -1 },
  { name: "notifications_user_isRead_createdAt_idx" }
);

export const Notification = model<INotification>(
  "Notification",
  notificationSchema
);
