import { Schema, model, type Types } from "mongoose";

export const PAYMENT_METHODS = ["sslcommerz", "stripe"] as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];

export const PAYMENT_RECORD_STATUSES = [
  "pending",
  "paid",
  "failed",
  "cancelled",
  "refunded",
] as const;
export type PaymentRecordStatus = (typeof PAYMENT_RECORD_STATUSES)[number];

export interface IPayment {
  orderId: Types.ObjectId;
  buyerId: Types.ObjectId;
  transactionId: string;
  amount: number;
  currency: string;
  method: PaymentMethod;
  status: PaymentRecordStatus;
  gatewaySessionId: string | null;
  gatewayTransactionId: string | null;
  gatewayResponse: Record<string, unknown> | null;
  refundReason: string | null;
  verifiedAt: Date | null;
  refundedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

const paymentSchema = new Schema<IPayment>(
  {
    orderId: {
      type: Schema.Types.ObjectId,
      required: true,
      index: true,
    },
    buyerId: {
      type: Schema.Types.ObjectId,
      required: true,
      index: true,
    },
    transactionId: {
      type: String,
      required: true,
      trim: true,
      unique: true,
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
    method: {
      type: String,
      enum: PAYMENT_METHODS,
      required: true,
    },
    status: {
      type: String,
      enum: PAYMENT_RECORD_STATUSES,
      default: "pending",
      required: true,
    },
    gatewaySessionId: {
      type: String,
      trim: true,
      default: null,
    },
    gatewayTransactionId: {
      type: String,
      trim: true,
      default: null,
    },
    gatewayResponse: {
      type: Schema.Types.Mixed,
      default: null,
    },
    refundReason: {
      type: String,
      trim: true,
      maxlength: 500,
      default: null,
    },
    verifiedAt: {
      type: Date,
      default: null,
    },
    refundedAt: {
      type: Date,
      default: null,
    },
  },
  {
    collection: "payments",
    timestamps: true,
    versionKey: false,
  }
);

paymentSchema.index(
  { buyerId: 1, createdAt: -1 },
  { name: "payments_buyer_createdAt_idx" }
);
paymentSchema.index(
  { orderId: 1, status: 1 },
  { name: "payments_order_status_idx" }
);
paymentSchema.index(
  { method: 1, status: 1, createdAt: -1 },
  { name: "payments_method_status_createdAt_idx" }
);

export const Payment = model<IPayment>("Payment", paymentSchema);
