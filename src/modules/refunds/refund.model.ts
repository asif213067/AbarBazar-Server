import { Schema, model, type Types } from "mongoose";
import {
  PAYMENT_METHODS,
  type PaymentMethod,
} from "../payments/payment.model.js";

export const REFUND_REASONS = [
  "item_not_received",
  "damaged_item",
  "not_as_described",
  "wrong_item",
  "changed_mind",
  "other",
] as const;
export type RefundReason = (typeof REFUND_REASONS)[number];

export const REFUND_REQUEST_STATUSES = [
  "pending",
  "approved",
  "rejected",
] as const;
export type RefundRequestStatus = (typeof REFUND_REQUEST_STATUSES)[number];

export interface IRefundRequest {
  orderId: Types.ObjectId;
  paymentId: Types.ObjectId;
  buyerId: Types.ObjectId;
  sellerId: Types.ObjectId;
  amount: number;
  currency: string;
  paymentMethod: PaymentMethod;
  reason: RefundReason;
  explanation: string | null;
  status: RefundRequestStatus;
  adminId: Types.ObjectId | null;
  adminNote: string | null;
  reviewedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

const refundRequestSchema = new Schema<IRefundRequest>(
  {
    orderId: {
      type: Schema.Types.ObjectId,
      required: true,
      index: true,
    },
    paymentId: {
      type: Schema.Types.ObjectId,
      required: true,
      index: true,
    },
    buyerId: {
      type: Schema.Types.ObjectId,
      required: true,
      index: true,
    },
    sellerId: {
      type: Schema.Types.ObjectId,
      required: true,
    },
    amount: {
      type: Number,
      required: true,
      min: 0,
    },
    currency: {
      type: String,
      required: true,
      default: "BDT",
      uppercase: true,
      trim: true,
    },
    paymentMethod: {
      type: String,
      enum: PAYMENT_METHODS,
      required: true,
    },
    reason: {
      type: String,
      enum: REFUND_REASONS,
      required: true,
    },
    explanation: {
      type: String,
      trim: true,
      maxlength: 1000,
      default: null,
    },
    status: {
      type: String,
      enum: REFUND_REQUEST_STATUSES,
      default: "pending",
      required: true,
    },
    adminId: {
      type: Schema.Types.ObjectId,
      default: null,
    },
    adminNote: {
      type: String,
      trim: true,
      maxlength: 500,
      default: null,
    },
    reviewedAt: {
      type: Date,
      default: null,
    },
  },
  {
    collection: "refund_requests",
    timestamps: true,
    versionKey: false,
  }
);

// Prevent duplicate pending refund requests for the same order at DB level.
refundRequestSchema.index(
  { orderId: 1 },
  {
    unique: true,
    partialFilterExpression: { status: "pending" },
    name: "refund_requests_order_pending_unique_idx",
  }
);

refundRequestSchema.index(
  { buyerId: 1, createdAt: -1 },
  { name: "refund_requests_buyer_createdAt_idx" }
);

refundRequestSchema.index(
  { status: 1, createdAt: -1 },
  { name: "refund_requests_status_createdAt_idx" }
);

export const RefundRequest = model<IRefundRequest>(
  "RefundRequest",
  refundRequestSchema
);
