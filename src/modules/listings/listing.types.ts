import type { PaginationMeta } from "../../utils/sendResponse.js";
import type {
  ListingCondition,
  ListingStatus,
} from "./listing.model.js";

export interface ListingImageInput {
  url: string;
  fileId?: string | null | undefined;
}

export interface ListingImageDTO {
  url: string;
  fileId: string | null;
}

export interface ListingCategorySummary {
  id: string;
  name: string;
  slug: string;
}

export interface ListingSellerSummary {
  id: string;
  name: string;
  businessName: string | null;
  profileImage: string | null;
}

export interface ListingDTO {
  id: string;
  title: string;
  description: string;
  images: ListingImageDTO[];
  price: number;
  categoryId: string;
  condition: ListingCondition;
  location: string;
  sellerId: string;
  status: ListingStatus;
  rejectionReason: string | null;
  reviewedBy: string | null;
  reviewedAt: Date | null;
  removalReason: string | null;
  removedBy: string | null;
  removedAt: Date | null;
  restoredBy: string | null;
  restoredAt: Date | null;
  isFeatured: boolean;
  views: number;
  createdAt: Date;
  updatedAt: Date;
}

export interface ListingWithDetailsDTO extends ListingDTO {
  category: ListingCategorySummary | null;
  seller: ListingSellerSummary | null;
}

export type ListingSortOption =
  | "newest"
  | "price_asc"
  | "price_desc"
  | "most_viewed";

export interface CreateListingInput {
  title: string;
  description: string;
  images: ListingImageInput[];
  price: number;
  categoryId: string;
  condition: ListingCondition;
  location: string;
}

export interface UpdateListingInput {
  title?: string | undefined;
  description?: string | undefined;
  images?: ListingImageInput[] | undefined;
  price?: number | undefined;
  categoryId?: string | undefined;
  condition?: ListingCondition | undefined;
  location?: string | undefined;
}

export interface PublicListingsQuery {
  page: number;
  limit: number;
  search?: string | undefined;
  category?: string | undefined;
  minPrice?: number | undefined;
  maxPrice?: number | undefined;
  condition?: ListingCondition | undefined;
  location?: string | undefined;
  sort: ListingSortOption;
}

export interface MyListingsQuery {
  page: number;
  limit: number;
  status?: ListingStatus | undefined;
}

export interface AdminListingsQuery {
  page: number;
  limit: number;
  search?: string | undefined;
  category?: string | undefined;
  status?: ListingStatus | undefined;
  isFeatured?: boolean | undefined;
  sort: ListingSortOption;
}

export interface RejectListingInput {
  rejectionReason?: string | undefined;
}

export interface RemoveListingInput {
  removalReason: string;
}

export interface FeatureListingInput {
  isFeatured: boolean;
}

export interface PaginatedListingsResult {
  listings: ListingWithDetailsDTO[];
  meta: PaginationMeta;
}
