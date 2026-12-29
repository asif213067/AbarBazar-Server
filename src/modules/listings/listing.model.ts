import { Schema, model, type Types } from "mongoose";

export const LISTING_CONDITIONS = [
  "new",
  "like-new",
  "used",
  "refurbished",
] as const;
export type ListingCondition = (typeof LISTING_CONDITIONS)[number];

export const LISTING_STATUSES = [
  "pending",
  "approved",
  "rejected",
  "active",
  "sold",
  "removed",
] as const;
export type ListingStatus = (typeof LISTING_STATUSES)[number];

export const PUBLIC_AVAILABLE_STATUSES: readonly ListingStatus[] = [
  "approved",
  "active",
];

export interface IListingImage {
  url: string;
  fileId: string | null;
}

export interface IListing {
  title: string;
  description: string;
  images: IListingImage[];
  price: number;
  categoryId: Types.ObjectId;
  condition: ListingCondition;
  location: string;
  sellerId: Types.ObjectId;
  status: ListingStatus;
  rejectionReason: string | null;
  reviewedBy: Types.ObjectId | null;
  reviewedAt: Date | null;
  removalReason: string | null;
  removedBy: Types.ObjectId | null;
  removedAt: Date | null;
  restoredBy: Types.ObjectId | null;
  restoredAt: Date | null;
  isFeatured: boolean;
  views: number;
  createdAt: Date;
  updatedAt: Date;
}

const listingImageSchema = new Schema<IListingImage>(
  {
    url: {
      type: String,
      required: true,
      trim: true,
      maxlength: 1000,
    },
    fileId: {
      type: String,
      trim: true,
      maxlength: 200,
      default: null,
    },
  },
  { _id: false }
);

const listingSchema = new Schema<IListing>(
  {
    title: {
      type: String,
      required: true,
      trim: true,
      minlength: 3,
      maxlength: 120,
    },
    description: {
      type: String,
      required: true,
      trim: true,
      minlength: 10,
      maxlength: 3000,
    },
    images: {
      type: [listingImageSchema],
      required: true,
      validate: {
        validator: (items: IListingImage[]) =>
          items.length >= 1 && items.length <= 8,
        message: "A listing must have between 1 and 8 images",
      },
    },
    price: {
      type: Number,
      required: true,
      min: 0,
    },
    categoryId: {
      type: Schema.Types.ObjectId,
      required: true,
      index: true,
    },
    condition: {
      type: String,
      enum: LISTING_CONDITIONS,
      required: true,
    },
    location: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 100,
    },
    sellerId: {
      type: Schema.Types.ObjectId,
      required: true,
      index: true,
    },
    status: {
      type: String,
      enum: LISTING_STATUSES,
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
    removalReason: {
      type: String,
      trim: true,
      maxlength: 500,
      default: null,
    },
    removedBy: {
      type: Schema.Types.ObjectId,
      default: null,
    },
    removedAt: {
      type: Date,
      default: null,
    },
    restoredBy: {
      type: Schema.Types.ObjectId,
      default: null,
    },
    restoredAt: {
      type: Date,
      default: null,
    },
    isFeatured: {
      type: Boolean,
      default: false,
      required: true,
    },
    views: {
      type: Number,
      default: 0,
      min: 0,
      required: true,
    },
  },
  {
    collection: "listings",
    timestamps: true,
    versionKey: false,
  }
);

listingSchema.index(
  { status: 1, createdAt: -1 },
  { name: "listings_status_createdAt_idx" }
);
listingSchema.index(
  { status: 1, categoryId: 1, price: 1 },
  { name: "listings_status_category_price_idx" }
);
listingSchema.index(
  { status: 1, isFeatured: 1, createdAt: -1 },
  { name: "listings_status_featured_createdAt_idx" }
);
listingSchema.index(
  { sellerId: 1, createdAt: -1 },
  { name: "listings_seller_createdAt_idx" }
);

export const Listing = model<IListing>("Listing", listingSchema);
