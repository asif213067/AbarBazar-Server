import { Schema, model, type Types } from "mongoose";
import { SELLER_STATUSES, type SellerStatus } from "../../constants/user.js";

export interface ISellerApplication {
  userId: Types.ObjectId;
  businessName: string;
  businessDescription: string;
  nidOrDocument: string;
  status: SellerStatus;
  rejectionReason?: string | null;
  reviewedBy?: Types.ObjectId | null;
  reviewedAt?: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

const sellerApplicationSchema = new Schema<ISellerApplication>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      required: true,
      index: true,
    },
    businessName: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 100,
    },
    businessDescription: {
      type: String,
      required: true,
      trim: true,
      minlength: 10,
      maxlength: 1000,
    },
    nidOrDocument: {
      type: String,
      required: true,
      trim: true,
      minlength: 3,
      maxlength: 500,
    },
    status: {
      type: String,
      enum: SELLER_STATUSES,
      default: "pending",
      required: true,
    },
    rejectionReason: {
      type: String,
      trim: true,
      maxlength: 500,
      default: null,
    },
    reviewedBy: {
      type: Schema.Types.ObjectId,
      default: null,
    },
    reviewedAt: {
      type: Date,
      default: null,
    },
  },
  {
    collection: "sellerApplications",
    timestamps: true,
    versionKey: false,
  }
);

// Prevent duplicate pending applications per user at the database level.
sellerApplicationSchema.index(
  { userId: 1 },
  {
    unique: true,
    partialFilterExpression: { status: "pending" },
    name: "unique_pending_application_per_user",
  }
);

sellerApplicationSchema.index(
  { status: 1, createdAt: -1 },
  { name: "applications_status_createdAt_idx" }
);

export const SellerApplication = model<ISellerApplication>(
  "SellerApplication",
  sellerApplicationSchema
);
