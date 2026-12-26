import type {
  ListingCondition,
  ListingStatus,
} from "../listings/listing.model.js";
import type {
  ListingCategorySummary,
  ListingImageDTO,
  ListingSellerSummary,
} from "../listings/listing.types.js";

export interface WishlistListingSummary {
  id: string;
  title: string;
  price: number;
  images: ListingImageDTO[];
  condition: ListingCondition;
  location: string;
  status: ListingStatus;
  isFeatured: boolean;
  isAvailable: boolean;
  category: ListingCategorySummary | null;
  seller: ListingSellerSummary | null;
}

export interface WishlistItemDTO {
  id: string;
  userId: string;
  listingId: string;
  isAvailable: boolean;
  isDeleted: boolean;
  listing: WishlistListingSummary | null;
  createdAt: Date;
}
