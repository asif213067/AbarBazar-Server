import { Schema, model, type Types } from "mongoose";

export interface IReview {
  orderId: Types.ObjectId;
  reviewerId: Types.ObjectId;
  sellerId: Types.ObjectId;
  listingId: Types.ObjectId;
  rating: number;
  comment: string;
  createdAt: Date;
  updatedAt: Date;
}

const reviewSchema = new Schema<IReview>(
  {
    orderId: {
      type: Schema.Types.ObjectId,
      required: true,
      unique: true,
    },
    reviewerId: {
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
    rating: {
      type: Number,
      required: true,
      min: 1,
      max: 5,
    },
    comment: {
      type: String,
      required: true,
      trim: true,
      minlength: 3,
      maxlength: 1000,
    },
  },
  {
    collection: "reviews",
    timestamps: true,
    versionKey: false,
  }
);

reviewSchema.index(
  { sellerId: 1, createdAt: -1 },
  { name: "reviews_seller_createdAt_idx" }
);
reviewSchema.index(
  { listingId: 1, createdAt: -1 },
  { name: "reviews_listing_createdAt_idx" }
);
reviewSchema.index(
  { reviewerId: 1, createdAt: -1 },
  { name: "reviews_reviewer_createdAt_idx" }
);

export const Review = model<IReview>("Review", reviewSchema);
