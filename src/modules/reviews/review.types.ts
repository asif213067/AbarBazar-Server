import type { PaginationMeta } from "../../utils/sendResponse.js";

export interface ReviewerSummary {
  id: string;
  name: string;
  profileImage: string | null;
}

export interface ReviewDTO {
  id: string;
  orderId: string;
  reviewerId: string;
  sellerId: string;
  listingId: string;
  rating: number;
  comment: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface ReviewWithReviewerDTO extends ReviewDTO {
  reviewer: ReviewerSummary | null;
}

export interface RatingSummary {
  averageRating: number;
  totalReviews: number;
}

export interface CreateReviewInput {
  orderId: string;
  rating: number;
  comment: string;
}

export interface UpdateReviewInput {
  rating?: number | undefined;
  comment?: string | undefined;
}

export interface ListReviewsQuery {
  page: number;
  limit: number;
}

export interface PaginatedReviewsResult {
  reviews: ReviewWithReviewerDTO[];
  meta: PaginationMeta;
  summary: RatingSummary;
}
