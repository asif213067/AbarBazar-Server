import { ObjectId, type Document } from "mongodb";
import { Types } from "mongoose";
import { getDb } from "../../config/db.js";
import { USER_COLLECTION } from "../../constants/user.js";
import { AppError } from "../../utils/AppError.js";
import { Category } from "../categories/category.model.js";
import {
  Listing,
  PUBLIC_AVAILABLE_STATUSES,
  type IListing,
} from "../listings/listing.model.js";
import type {
  ListingCategorySummary,
  ListingSellerSummary,
} from "../listings/listing.types.js";
import { WishlistItem } from "./wishlist.model.js";
import type {
  WishlistItemDTO,
  WishlistListingSummary,
} from "./wishlist.types.js";

function isDuplicateKeyError(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code?: unknown }).code === 11000
  );
}

function toSellerSummary(doc: Document): ListingSellerSummary {
  return {
    id: String(doc._id),
    name: typeof doc.name === "string" ? doc.name : "",
    businessName: typeof doc.businessName === "string" ? doc.businessName : null,
    profileImage: typeof doc.profileImage === "string" ? doc.profileImage : null,
  };
}

async function buildListingSummaryMap(
  listingIds: Types.ObjectId[]
): Promise<Map<string, WishlistListingSummary>> {
  if (listingIds.length === 0) {
    return new Map();
  }

  const listingDocs = await Listing.find({ _id: { $in: listingIds } }).lean();
  if (listingDocs.length === 0) {
    return new Map();
  }

  const categoryIds = [
    ...new Set(listingDocs.map((doc) => doc.categoryId.toString())),
  ].map((id) => new Types.ObjectId(id));

  const sellerIds = [
    ...new Set(listingDocs.map((doc) => doc.sellerId.toString())),
  ].map((id) => new ObjectId(id));

  const [categoryDocs, sellerDocs] = await Promise.all([
    Category.find({ _id: { $in: categoryIds } })
      .select({ name: 1, slug: 1 })
      .lean(),
    getDb()
      .collection(USER_COLLECTION)
      .find(
        { _id: { $in: sellerIds } },
        { projection: { name: 1, businessName: 1, profileImage: 1 } }
      )
      .toArray(),
  ]);

  const categoryMap = new Map<string, ListingCategorySummary>(
    categoryDocs.map((cat) => [
      cat._id.toString(),
      { id: cat._id.toString(), name: cat.name, slug: cat.slug },
    ])
  );

  const sellerMap = new Map<string, ListingSellerSummary>(
    sellerDocs.map((seller) => [String(seller._id), toSellerSummary(seller)])
  );

  const result = new Map<string, WishlistListingSummary>();
  for (const doc of listingDocs as Array<IListing & { _id: Types.ObjectId }>) {
    const isAvailable = PUBLIC_AVAILABLE_STATUSES.includes(doc.status);
    result.set(doc._id.toString(), {
      id: doc._id.toString(),
      title: doc.title,
      price: doc.price,
      images: doc.images.map((img) => ({
        url: img.url,
        fileId: img.fileId ?? null,
      })),
      condition: doc.condition,
      location: doc.location,
      status: doc.status,
      isFeatured: doc.isFeatured,
      isAvailable,
      category: categoryMap.get(doc.categoryId.toString()) ?? null,
      seller: sellerMap.get(doc.sellerId.toString()) ?? null,
    });
  }

  return result;
}

export async function getMyWishlist(userId: string): Promise<WishlistItemDTO[]> {
  const items = await WishlistItem.find({
    userId: new Types.ObjectId(userId),
  })
    .sort({ createdAt: -1 })
    .lean();

  if (items.length === 0) {
    return [];
  }

  const listingIds = items.map((item) => item.listingId);
  const listingMap = await buildListingSummaryMap(listingIds);

  return items.map((item) => {
    const listingKey = item.listingId.toString();
    const listing = listingMap.get(listingKey) ?? null;
    const isDeleted = listing === null;
    const isAvailable = listing !== null && listing.isAvailable;

    return {
      id: item._id.toString(),
      userId: item.userId.toString(),
      listingId: listingKey,
      isAvailable,
      isDeleted,
      listing,
      createdAt: item.createdAt,
    };
  });
}

export async function addToWishlist(
  userId: string,
  listingId: string
): Promise<WishlistItemDTO> {
  if (!Types.ObjectId.isValid(listingId)) {
    throw new AppError(400, "Invalid listing ID");
  }

  const listingObjectId = new Types.ObjectId(listingId);
  const userObjectId = new Types.ObjectId(userId);

  const listing = await Listing.findById(listingObjectId)
    .select({ status: 1 })
    .lean();

  if (!listing) {
    throw new AppError(404, "Listing not found");
  }

  if (!PUBLIC_AVAILABLE_STATUSES.includes(listing.status)) {
    throw new AppError(
      409,
      "Only available approved listings can be added to your wishlist"
    );
  }

  try {
    const created = await WishlistItem.create({
      userId: userObjectId,
      listingId: listingObjectId,
    });

    const listingMap = await buildListingSummaryMap([listingObjectId]);
    const summary = listingMap.get(listingObjectId.toString()) ?? null;

    return {
      id: created._id.toString(),
      userId: created.userId.toString(),
      listingId: created.listingId.toString(),
      isAvailable: summary !== null && summary.isAvailable,
      isDeleted: summary === null,
      listing: summary,
      createdAt: created.createdAt,
    };
  } catch (error) {
    if (isDuplicateKeyError(error)) {
      throw new AppError(409, "Listing is already in your wishlist");
    }
    throw error;
  }
}

export async function removeFromWishlist(
  userId: string,
  listingId: string
): Promise<{ listingId: string }> {
  if (!Types.ObjectId.isValid(listingId)) {
    throw new AppError(400, "Invalid listing ID");
  }

  const deleted = await WishlistItem.findOneAndDelete({
    userId: new Types.ObjectId(userId),
    listingId: new Types.ObjectId(listingId),
  }).lean();

  if (!deleted) {
    throw new AppError(404, "Listing is not in your wishlist");
  }

  return { listingId: deleted.listingId.toString() };
}
