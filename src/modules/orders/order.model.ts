import { Schema, model, type Types } from "mongoose";

export const ORDER_STATUSES = [
  "pending",
  "confirmed",
  "shipped",
  "delivered",
  "cancelled",
  "refunded",
] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];

export const PAYMENT_STATUSES = [
  "unpaid",
  "paid",
  "failed",
  "refunded",
] as const;
export type PaymentStatus = (typeof PAYMENT_STATUSES)[number];

export const ACTIVE_ORDER_STATUSES: readonly OrderStatus[] = [
  "pending",
  "confirmed",
  "shipped",
  "delivered",
];

export interface IShippingAddress {
  fullName: string;
  phone: string;
  addressLine: string;
  city: string;
  postalCode?: string | null;
  notes?: string | null;
}

export interface IListingSnapshot {
  title: string;
  price: number;
  imageUrl: string | null;
}

export interface IOrder {
  buyerId: Types.ObjectId;
  sellerId: Types.ObjectId;
  listingId: Types.ObjectId;
  listingSnapshot: IListingSnapshot;
  amount: number;
  status: OrderStatus;
  paymentStatus: PaymentStatus;
  shippingAddress: IShippingAddress;
  shippedAt: Date | null;
  deliveredAt: Date | null;
  cancelledAt: Date | null;
  cancelledBy: Types.ObjectId | null;
  createdAt: Date;
  updatedAt: Date;
}

const shippingAddressSchema = new Schema<IShippingAddress>(
  {
    fullName: { type: String, required: true, trim: true, maxlength: 100 },
    phone: { type: String, required: true, trim: true, maxlength: 25 },
    addressLine: { type: String, required: true, trim: true, maxlength: 300 },
    city: { type: String, required: true, trim: true, maxlength: 100 },
    postalCode: { type: String, trim: true, maxlength: 20, default: null },
    notes: { type: String, trim: true, maxlength: 500, default: null },
  },
  { _id: false }
);

const listingSnapshotSchema = new Schema<IListingSnapshot>(
  {
    title: { type: String, required: true, trim: true },
    price: { type: Number, required: true, min: 0 },
    imageUrl: { type: String, trim: true, default: null },
  },
  { _id: false }
);

const orderSchema = new Schema<IOrder>(
  {
    buyerId: {
      type: Schema.Types.ObjectId,
      required: true,
      index: true,
    },
    sellerId: {
      type: Schema.Types.ObjectId,
      required: true,
      index: true,
    },
    listingId: {
      type: Schema.Types.ObjectId,
      required: true,
      index: true,
    },
    listingSnapshot: {
      type: listingSnapshotSchema,
      required: true,
    },
    amount: {
      type: Number,
      required: true,
      min: 0,
    },
    status: {
      type: String,
      enum: ORDER_STATUSES,
      default: "pending",
      required: true,
    },
    paymentStatus: {
      type: String,
      enum: PAYMENT_STATUSES,
      default: "unpaid",
      required: true,
    },
    shippingAddress: {
      type: shippingAddressSchema,
      required: true,
    },
    shippedAt: {
      type: Date,
      default: null,
    },
    deliveredAt: {
      type: Date,
      default: null,
    },
    cancelledAt: {
      type: Date,
      default: null,
    },
    cancelledBy: {
      type: Schema.Types.ObjectId,
      default: null,
    },
  },
  {
    collection: "orders",
    timestamps: true,
    versionKey: false,
  }
);

// Prevent more than one active order for the same listing at the DB level.
orderSchema.index(
  { listingId: 1 },
  {
    unique: true,
    partialFilterExpression: {
      status: { $in: ["pending", "confirmed", "shipped", "delivered"] },
    },
    name: "unique_active_order_per_listing",
  }
);

orderSchema.index(
  { buyerId: 1, createdAt: -1 },
  { name: "orders_buyer_createdAt_idx" }
);
orderSchema.index(
  { sellerId: 1, createdAt: -1 },
  { name: "orders_seller_createdAt_idx" }
);
orderSchema.index(
  { status: 1, paymentStatus: 1, createdAt: -1 },
  { name: "orders_status_payment_createdAt_idx" }
);

export const Order = model<IOrder>("Order", orderSchema);
