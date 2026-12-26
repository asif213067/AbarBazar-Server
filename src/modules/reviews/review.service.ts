import { ObjectId, type Document } from "mongodb";
import { Types } from "mongoose";
import { getDb } from "../../config/db.js";
import { USER_COLLECTION } from "../../constants/user.js";
import { AppError } from "../../utils/AppError.js";
import { Order } from "../orders/order.model.js";
import { Review, type IReview } from "./review.model.js";
import type {
  CreateReviewInput,
  ListReviewsQuery,
  PaginatedReviewsResult,
  RatingSummary,
  ReviewDTO,
  ReviewerSummary,
  ReviewWithReviewerDTO,
  UpdateReviewInput,
} from "./review.types.js";

function isDuplicateKeyError(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code?: unknown }).code === 11000
  );
}

function toReviewDTO(doc: IReview & { _id: Types.ObjectId }): ReviewDTO {
  return {
    id: doc._id.toString(),
    orderId: doc.orderId.toString(),
    reviewerId: doc.reviewerId.toString(),
    sellerId: doc.sellerId.toString(),
    listingId: doc.listingId.toString(),
    rating: doc.rating,
    comment: doc.comment,
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
  };
}

function toReviewerSummary(doc: Document): ReviewerSummary {
  return {
    id: String(doc._id),
    name: typeof doc.name === "string" ? doc.name : "",
    profileImage: typeof doc.profileImage === "string" ? doc.profileImage : null,
  };
}

async function attachReviewers(
  docs: Array<IReview & { _id: Types.ObjectId }>
): Promise<ReviewWithReviewerDTO[]> {
  if (docs.length === 0) {
    return [];
  }

  const reviewerIds = [
    ...new Set(docs.map((doc) => doc.reviewerId.toString())),
  ].map((id) => new ObjectId(id));

  const userDocs = await getDb()
    .collection(USER_COLLECTION)
    .find(
      { _id: { $in: reviewerIds } },
      { projection: { name: 1, profileImage: 1 } }
    )
    .toArray();

  const userMap = new Map<string, ReviewerSummary>(
    userDocs.map((doc) => [String(doc._id), toReviewerSummary(doc)])
  );

  return docs.map((doc) => ({
    ...toReviewDTO(doc),
    reviewer: userMap.get(doc.reviewerId.toString()) ?? null,
  }));
}

async function getRatingSummary(
  matchFilter: Record<string, unknown>
): Promise<RatingSummary> {
  const agg = await Review.aggregate<{
    averageRating: number;
    totalReviews: number;
  }>([
    { $match: matchFilter },
    {
      $group: {
        _id: null,
        averageRating: { $avg: "$rating" },
        totalReviews: { $sum: 1 },
      },
    },
    {
      $project: {
        _id: 0,
        averageRating: { $round: ["$averageRating", 2] },
        totalReviews: 1,
      },
    },
  ]);

  return agg[0] ?? { averageRating: 0, totalReviews: 0 };
}

async function listReviewsWithSummary(
  filter: Record<string, unknown>,
  query: ListReviewsQuery
): Promise<PaginatedReviewsResult> {
  const skip = (query.page - 1) * query.limit;

  const [docs, summary] = await Promise.all([
    Review.find(filter)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(query.limit)
      .lean(),
    getRatingSummary(filter),
  ]);

  const reviews = await attachReviewers(docs);
  const total = summary.totalReviews;

  return {
    reviews,
    summary,
    meta: {
      page: query.page,
      limit: query.limit,
      total,
      totalPages: total === 0 ? 0 : Math.ceil(total / query.limit),
    },
  };
}

export async function createReview(
  reviewerId: string,
  input: CreateReviewInput
): Promise<ReviewDTO> {
  if (!Types.ObjectId.isValid(input.orderId)) {
    throw new AppError(400, "Invalid order ID");
  }

  const orderObjectId = new Types.ObjectId(input.orderId);
  const order = await Order.findById(orderObjectId).lean();

  if (!order) {
    throw new AppError(404, "Order not found");
  }

  if (order.buyerId.toString() !== reviewerId) {
    throw new AppError(403, "You can only review your own orders");
  }

  if (order.status !== "delivered") {
    throw new AppError(
      409,
      `Reviews can only be submitted after order delivery (current status: ${order.status})`
    );
  }

  // Validate the seller still exists in the user collection.
  const sellerExists = await getDb()
    .collection(USER_COLLECTION)
    .findOne(
      { _id: new ObjectId(order.sellerId.toString()) },
      { projection: { _id: 1 } }
    );

  if (!sellerExists) {
    throw new AppError(404, "Seller account not found");
  }

  const existing = await Review.findOne({ orderId: orderObjectId })
    .select({ _id: 1 })
    .lean();

  if (existing) {
    throw new AppError(409, "A review has already been submitted for this order");
  }

  try {
    const created = await Review.create({
      orderId: order._id,
      reviewerId: order.buyerId,
      sellerId: order.sellerId,
      listingId: order.listingId,
      rating: input.rating,
      comment: input.comment,
    });

    return toReviewDTO(created);
  } catch (error) {
    if (isDuplicateKeyError(error)) {
      throw new AppError(
        409,
        "A review has already been submitted for this order"
      );
    }
    throw error;
  }
}

export async function updateOwnReview(
  reviewId: string,
  reviewerId: string,
  input: UpdateReviewInput
): Promise<ReviewDTO> {
  if (!Types.ObjectId.isValid(reviewId)) {
    throw new AppError(400, "Invalid review ID");
  }

  const existing = await Review.findById(new Types.ObjectId(reviewId)).lean();
  if (!existing) {
    throw new AppError(404, "Review not found");
  }

  if (existing.reviewerId.toString() !== reviewerId) {
    throw new AppError(403, "You can only edit your own reviews");
  }

  const updateFields: Record<string, unknown> = {};
  if (input.rating !== undefined) {
    updateFields.rating = input.rating;
  }
  if (input.comment !== undefined) {
    updateFields.comment = input.comment;
  }

  const updated = await Review.findByIdAndUpdate(
    existing._id,
    { $set: updateFields },
    { returnDocument: "after", runValidators: true }
  ).lean();

  if (!updated) {
    throw new AppError(404, "Review not found");
  }

  return toReviewDTO(updated);
}

export async function deleteOwnReview(
  reviewId: string,
  reviewerId: string
): Promise<ReviewDTO> {
  if (!Types.ObjectId.isValid(reviewId)) {
    throw new AppError(400, "Invalid review ID");
  }

  const existing = await Review.findById(new Types.ObjectId(reviewId)).lean();
  if (!existing) {
    throw new AppError(404, "Review not found");
  }

  if (existing.reviewerId.toString() !== reviewerId) {
    throw new AppError(403, "You can only delete your own reviews");
  }

  const deleted = await Review.findByIdAndDelete(existing._id).lean();
  if (!deleted) {
    throw new AppError(404, "Review not found");
  }

  return toReviewDTO(deleted);
}

export async function listSellerReviews(
  sellerId: string,
  query: ListReviewsQuery
): Promise<PaginatedReviewsResult> {
  if (!Types.ObjectId.isValid(sellerId)) {
    throw new AppError(400, "Invalid seller ID");
  }

  return listReviewsWithSummary(
    { sellerId: new Types.ObjectId(sellerId) },
    query
  );
}

export async function listListingReviews(
  listingId: string,
  query: ListReviewsQuery
): Promise<PaginatedReviewsResult> {
  if (!Types.ObjectId.isValid(listingId)) {
    throw new AppError(400, "Invalid listing ID");
  }

  return listReviewsWithSummary(
    { listingId: new Types.ObjectId(listingId) },
    query
  );
}

export async function listMyReviews(
  reviewerId: string,
  query: ListReviewsQuery
): Promise<PaginatedReviewsResult> {
  return listReviewsWithSummary(
    { reviewerId: new Types.ObjectId(reviewerId) },
    query
  );
}

export async function listAdminReviews(
  query: ListReviewsQuery
): Promise<PaginatedReviewsResult> {
  return listReviewsWithSummary({}, query);
}

export async function deleteReviewByAdmin(
  reviewId: string
): Promise<ReviewDTO> {
  if (!Types.ObjectId.isValid(reviewId)) {
    throw new AppError(400, "Invalid review ID");
  }

  const deleted = await Review.findByIdAndDelete(
    new Types.ObjectId(reviewId)
  ).lean();

  if (!deleted) {
    throw new AppError(404, "Review not found");
  }

  return toReviewDTO(deleted);
}
