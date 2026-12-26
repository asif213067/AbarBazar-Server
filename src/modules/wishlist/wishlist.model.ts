import { Schema, model, type Types } from "mongoose";

export interface IWishlistItem {
  userId: Types.ObjectId;
  listingId: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const wishlistItemSchema = new Schema<IWishlistItem>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      required: true,
    },
    listingId: {
      type: Schema.Types.ObjectId,
      required: true,
    },
  },
  {
    collection: "wishlists",
    timestamps: true,
    versionKey: false,
  }
);

wishlistItemSchema.index(
  { userId: 1, listingId: 1 },
  {
    unique: true,
    name: "unique_user_listing_wishlist",
  }
);

wishlistItemSchema.index(
  { userId: 1, createdAt: -1 },
  {
    name: "wishlists_user_createdAt_idx",
  }
);

export const WishlistItem = model<IWishlistItem>(
  "WishlistItem",
  wishlistItemSchema
);
