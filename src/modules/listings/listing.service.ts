import { ObjectId, type Document } from "mongodb";
import { Types, type SortOrder } from "mongoose";
import { getDb } from "../../config/db.js";
import { USER_COLLECTION } from "../../constants/user.js";
import { AppError } from "../../utils/AppError.js";
import { Category } from "../categories/category.model.js";
import { createNotificationSafe } from "../notifications/notification.service.js";
import {
  Listing,
  PUBLIC_AVAILABLE_STATUSES,
  type IListing,
} from "./listing.model.js";
import type {
  AdminListingsQuery,
  CreateListingInput,
  ListingCategorySummary,
  ListingDTO,
  ListingSellerSummary,
  ListingSortOption,
  ListingWithDetailsDTO,
  MyListingsQuery,
  PaginatedListingsResult,
  PublicListingsQuery,
  RejectListingInput,
  RemoveListingInput,
  UpdateListingInput,
} from "./listing.types.js";

const ORDERS_COLLECTION = "orders";
const ACTIVE_ORDER_STATUSES_LIST = ["pending", "confirmed", "shipped"] as const;

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function getSortSpec(sort: ListingSortOption): Record<string, SortOrder> {
  switch (sort) {
    case "price_asc":
      return { price: 1, createdAt: -1 };
    case "price_desc":
      return { price: -1, createdAt: -1 };
    case "most_viewed":
      return { views: -1, createdAt: -1 };
    case "newest":
    default:
      return { createdAt: -1 };
  }
}

function toListingDTO(doc: IListing & { _id: Types.ObjectId }): ListingDTO {
  return {
    id: doc._id.toString(),
    title: doc.title,
    description: doc.description,
    images: doc.images.map((img) => ({
      url: img.url,
      fileId: img.fileId ?? null,
    })),
    price: doc.price,
    categoryId: doc.categoryId.toString(),
    condition: doc.condition,
    location: doc.location,
    sellerId: doc.sellerId.toString(),
    status: doc.status,
    rejectionReason: doc.rejectionReason ?? null,
    reviewedBy: doc.reviewedBy ? doc.reviewedBy.toString() : null,
    reviewedAt: doc.reviewedAt ?? null,
    removalReason: doc.removalReason ?? null,
    removedBy: doc.removedBy ? doc.removedBy.toString() : null,
    removedAt: doc.removedAt ?? null,
    restoredBy: doc.restoredBy ? doc.restoredBy.toString() : null,
    restoredAt: doc.restoredAt ?? null,
    isFeatured: doc.isFeatured,
    views: doc.views,
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
  };
}

function toSellerSummary(doc: Document): ListingSellerSummary {
  return {
    id: String(doc._id),
    name: typeof doc.name === "string" ? doc.name : "",
    businessName: typeof doc.businessName === "string" ? doc.businessName : null,
    profileImage: typeof doc.profileImage === "string" ? doc.profileImage : null,
  };
}

async function attachDetails(
  docs: Array<IListing & { _id: Types.ObjectId }>
): Promise<ListingWithDetailsDTO[]> {
  if (docs.length === 0) {
    return [];
  }

  const categoryIds = [
    ...new Set(docs.map((doc) => doc.categoryId.toString())),
  ].map((id) => new Types.ObjectId(id));

  const sellerIds = [
    ...new Set(docs.map((doc) => doc.sellerId.toString())),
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

  return docs.map((doc) => ({
    ...toListingDTO(doc),
    category: categoryMap.get(doc.categoryId.toString()) ?? null,
    seller: sellerMap.get(doc.sellerId.toString()) ?? null,
  }));
}

async function resolveCategoryIdFilter(
  categoryParam: string
): Promise<Types.ObjectId | null> {
  const trimmed = categoryParam.trim();
  if (Types.ObjectId.isValid(trimmed)) {
    return new Types.ObjectId(trimmed);
  }

  const category = await Category.findOne({ slug: trimmed.toLowerCase() })
    .select({ _id: 1 })
    .lean();

  return category ? category._id : null;
}

async function ensureActiveCategoryExists(categoryId: string): Promise<Types.ObjectId> {
  if (!Types.ObjectId.isValid(categoryId)) {
    throw new AppError(400, "Invalid category ID");
  }

  const categoryObjectId = new Types.ObjectId(categoryId);
  const category = await Category.findOne({
    _id: categoryObjectId,
    isActive: true,
  })
    .select({ _id: 1 })
    .lean();

  if (!category) {
    throw new AppError(400, "Selected category does not exist or is inactive");
  }

  return categoryObjectId;
}

export async function listPublicListings(
  query: PublicListingsQuery
): Promise<PaginatedListingsResult> {
  const filter: Record<string, unknown> = {
    status: { $in: PUBLIC_AVAILABLE_STATUSES },
  };

  if (query.category) {
    const resolvedCategoryId = await resolveCategoryIdFilter(query.category);
    if (!resolvedCategoryId) {
      return {
        listings: [],
        meta: { page: query.page, limit: query.limit, total: 0, totalPages: 0 },
      };
    }
    filter.categoryId = resolvedCategoryId;
  }

  if (query.condition) {
    filter.condition = query.condition;
  }

  if (query.location) {
    filter.location = new RegExp(escapeRegex(query.location), "i");
  }

  if (query.minPrice !== undefined || query.maxPrice !== undefined) {
    const priceFilter: Record<string, number> = {};
    if (query.minPrice !== undefined) {
      priceFilter.$gte = query.minPrice;
    }
    if (query.maxPrice !== undefined) {
      priceFilter.$lte = query.maxPrice;
    }
    filter.price = priceFilter;
  }

  if (query.search) {
    const pattern = new RegExp(escapeRegex(query.search), "i");
    filter.$or = [{ title: pattern }, { description: pattern }];
  }

  const skip = (query.page - 1) * query.limit;
  const sortSpec = getSortSpec(query.sort);

  const [docs, total] = await Promise.all([
    Listing.find(filter)
      .sort(sortSpec)
      .skip(skip)
      .limit(query.limit)
      .lean(),
    Listing.countDocuments(filter),
  ]);

  const listings = await attachDetails(docs);

  return {
    listings,
    meta: {
      page: query.page,
      limit: query.limit,
      total,
      totalPages: total === 0 ? 0 : Math.ceil(total / query.limit),
    },
  };
}

export async function listFeaturedListings(
  limit: number
): Promise<ListingWithDetailsDTO[]> {
  const docs = await Listing.find({
    status: { $in: PUBLIC_AVAILABLE_STATUSES },
    isFeatured: true,
  })
    .sort({ createdAt: -1 })
    .limit(limit)
    .lean();

  return attachDetails(docs);
}

export async function getPublicListingById(
  listingId: string
): Promise<ListingWithDetailsDTO> {
  if (!Types.ObjectId.isValid(listingId)) {
    throw new AppError(400, "Invalid listing ID");
  }

  const doc = await Listing.findOneAndUpdate(
    {
      _id: new Types.ObjectId(listingId),
      status: { $in: ["approved", "active", "sold"] },
    },
    { $inc: { views: 1 } },
    { returnDocument: "after" }
  ).lean();

  if (!doc) {
    throw new AppError(404, "Listing not found");
  }

  const [withDetails] = await attachDetails([doc]);
  return withDetails!;
}

export async function createListing(
  sellerId: string,
  input: CreateListingInput
): Promise<ListingDTO> {
  const categoryObjectId = await ensureActiveCategoryExists(input.categoryId);

  const created = await Listing.create({
    title: input.title,
    description: input.description,
    images: input.images.map((img) => ({
      url: img.url,
      fileId: img.fileId ?? null,
    })),
    price: input.price,
    categoryId: categoryObjectId,
    condition: input.condition,
    location: input.location,
    sellerId: new Types.ObjectId(sellerId),
    status: "pending",
    rejectionReason: null,
    reviewedBy: null,
    reviewedAt: null,
    isFeatured: false,
    views: 0,
  });

  return toListingDTO(created);
}

export async function listSellerOwnListings(
  sellerId: string,
  query: MyListingsQuery
): Promise<PaginatedListingsResult> {
  const filter: Record<string, unknown> = {
    sellerId: new Types.ObjectId(sellerId),
  };

  if (query.status) {
    filter.status = query.status;
  }

  const skip = (query.page - 1) * query.limit;

  const [docs, total] = await Promise.all([
    Listing.find(filter)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(query.limit)
      .lean(),
    Listing.countDocuments(filter),
  ]);

  const listings = await attachDetails(docs);

  return {
    listings,
    meta: {
      page: query.page,
      limit: query.limit,
      total,
      totalPages: total === 0 ? 0 : Math.ceil(total / query.limit),
    },
  };
}

export async function updateSellerListing(
  listingId: string,
  sellerId: string,
  input: UpdateListingInput
): Promise<ListingDTO> {
  if (!Types.ObjectId.isValid(listingId)) {
    throw new AppError(400, "Invalid listing ID");
  }

  const existing = await Listing.findById(new Types.ObjectId(listingId)).lean();

  if (!existing) {
    throw new AppError(404, "Listing not found");
  }

  if (existing.sellerId.toString() !== sellerId) {
    throw new AppError(403, "You can only edit your own listings");
  }

  if (existing.status === "sold") {
    throw new AppError(409, "Sold listings cannot be edited");
  }

  if (existing.status === "removed") {
    throw new AppError(
      409,
      "Removed listings cannot be edited. Please contact support."
    );
  }

  const updateFields: Record<string, unknown> = {};

  if (input.title !== undefined) {
    updateFields.title = input.title;
  }
  if (input.description !== undefined) {
    updateFields.description = input.description;
  }
  if (input.images !== undefined) {
    updateFields.images = input.images.map((img) => ({
      url: img.url,
      fileId: img.fileId ?? null,
    }));
  }
  if (input.price !== undefined) {
    updateFields.price = input.price;
  }
  if (input.condition !== undefined) {
    updateFields.condition = input.condition;
  }
  if (input.location !== undefined) {
    updateFields.location = input.location;
  }
  if (input.categoryId !== undefined) {
    updateFields.categoryId = await ensureActiveCategoryExists(input.categoryId);
  }

  // Editing a rejected listing resubmits it for admin moderation.
  if (existing.status === "rejected") {
    updateFields.status = "pending";
    updateFields.rejectionReason = null;
    updateFields.reviewedBy = null;
    updateFields.reviewedAt = null;
    updateFields.isFeatured = false;
  }

  const updated = await Listing.findByIdAndUpdate(
    existing._id,
    { $set: updateFields },
    { returnDocument: "after", runValidators: true }
  ).lean();

  if (!updated) {
    throw new AppError(404, "Listing not found");
  }

  return toListingDTO(updated);
}

export async function deleteSellerListing(
  listingId: string,
  sellerId: string
): Promise<ListingDTO> {
  if (!Types.ObjectId.isValid(listingId)) {
    throw new AppError(400, "Invalid listing ID");
  }

  const existing = await Listing.findById(new Types.ObjectId(listingId)).lean();

  if (!existing) {
    throw new AppError(404, "Listing not found");
  }

  if (existing.sellerId.toString() !== sellerId) {
    throw new AppError(403, "You can only delete your own listings");
  }

  if (existing.status === "sold") {
    throw new AppError(409, "Sold listings cannot be deleted");
  }

  if (existing.status === "removed") {
    throw new AppError(409, "Removed listings cannot be deleted");
  }

  const orderCount = await getDb()
    .collection(ORDERS_COLLECTION)
    .countDocuments({
      listingId: { $in: [new ObjectId(listingId), listingId] },
    });

  if (orderCount > 0) {
    throw new AppError(
      409,
      "Cannot delete a listing that has associated order history"
    );
  }

  const deleted = await Listing.findByIdAndDelete(existing._id).lean();
  if (!deleted) {
    throw new AppError(404, "Listing not found");
  }

  return toListingDTO(deleted);
}

export async function listAdminListings(
  query: AdminListingsQuery
): Promise<PaginatedListingsResult> {
  const filter: Record<string, unknown> = {};

  if (query.status) {
    filter.status = query.status;
  }

  if (query.isFeatured !== undefined) {
    filter.isFeatured = query.isFeatured;
  }

  if (query.category) {
    const resolvedCategoryId = await resolveCategoryIdFilter(query.category);
    if (!resolvedCategoryId) {
      return {
        listings: [],
        meta: { page: query.page, limit: query.limit, total: 0, totalPages: 0 },
      };
    }
    filter.categoryId = resolvedCategoryId;
  }

  if (query.search) {
    const pattern = new RegExp(escapeRegex(query.search), "i");
    filter.$or = [{ title: pattern }, { description: pattern }];
  }

  const skip = (query.page - 1) * query.limit;
  const sortSpec = getSortSpec(query.sort);

  const [docs, total] = await Promise.all([
    Listing.find(filter)
      .sort(sortSpec)
      .skip(skip)
      .limit(query.limit)
      .lean(),
    Listing.countDocuments(filter),
  ]);

  const listings = await attachDetails(docs);

  return {
    listings,
    meta: {
      page: query.page,
      limit: query.limit,
      total,
      totalPages: total === 0 ? 0 : Math.ceil(total / query.limit),
    },
  };
}

export async function updateListingByAdmin(
  listingId: string,
  input: UpdateListingInput
): Promise<ListingDTO> {
  if (!Types.ObjectId.isValid(listingId)) {
    throw new AppError(400, "Invalid listing ID");
  }

  const existing = await Listing.findById(new Types.ObjectId(listingId)).lean();

  if (!existing) {
    throw new AppError(404, "Listing not found");
  }

  const updateFields: Record<string, unknown> = {};

  if (input.title !== undefined) {
    updateFields.title = input.title;
  }
  if (input.description !== undefined) {
    updateFields.description = input.description;
  }
  if (input.images !== undefined) {
    updateFields.images = input.images.map((img) => ({
      url: img.url,
      fileId: img.fileId ?? null,
    }));
  }
  if (input.price !== undefined) {
    updateFields.price = input.price;
  }
  if (input.condition !== undefined) {
    updateFields.condition = input.condition;
  }
  if (input.location !== undefined) {
    updateFields.location = input.location;
  }
  if (input.categoryId !== undefined) {
    updateFields.categoryId = await ensureActiveCategoryExists(input.categoryId);
  }

  const updated = await Listing.findByIdAndUpdate(
    existing._id,
    { $set: updateFields },
    { returnDocument: "after", runValidators: true }
  ).lean();

  if (!updated) {
    throw new AppError(404, "Listing not found");
  }

  return toListingDTO(updated);
}

export async function approveListing(
  listingId: string,
  adminId: string
): Promise<ListingDTO> {
  if (!Types.ObjectId.isValid(listingId)) {
    throw new AppError(400, "Invalid listing ID");
  }

  const existing = await Listing.findById(new Types.ObjectId(listingId)).lean();
  if (!existing) {
    throw new AppError(404, "Listing not found");
  }

  if (existing.status === "sold") {
    throw new AppError(409, "Sold listings cannot be approved or reactivated");
  }

  if (existing.status !== "pending" && existing.status !== "rejected") {
    throw new AppError(
      409,
      `Only pending or rejected listings can be approved (current status: ${existing.status})`
    );
  }

  const updated = await Listing.findOneAndUpdate(
    { _id: existing._id, status: { $in: ["pending", "rejected"] } },
    {
      $set: {
        status: "approved",
        rejectionReason: null,
        reviewedBy: new Types.ObjectId(adminId),
        reviewedAt: new Date(),
      },
    },
    { returnDocument: "after" }
  ).lean();

  if (!updated) {
    throw new AppError(409, "Listing has already been moderated");
  }

  await createNotificationSafe({
    userId: updated.sellerId.toString(),
    type: "listing_moderation",
    title: "Listing approved",
    message: `Your listing "${updated.title}" has been approved and is now live on AbarBazar.`,
    relatedId: updated._id.toString(),
    relatedType: "listing",
  });

  return toListingDTO(updated);
}

export async function rejectListing(
  listingId: string,
  adminId: string,
  input: RejectListingInput
): Promise<ListingDTO> {
  if (!Types.ObjectId.isValid(listingId)) {
    throw new AppError(400, "Invalid listing ID");
  }

  const existing = await Listing.findById(new Types.ObjectId(listingId)).lean();
  if (!existing) {
    throw new AppError(404, "Listing not found");
  }

  if (existing.status === "sold") {
    throw new AppError(409, "Sold listings cannot be rejected");
  }

  if (
    existing.status !== "pending" &&
    existing.status !== "approved" &&
    existing.status !== "active"
  ) {
    throw new AppError(
      409,
      `Only pending, approved, or active listings can be rejected (current status: ${existing.status})`
    );
  }

  const updated = await Listing.findOneAndUpdate(
    {
      _id: existing._id,
      status: { $in: ["pending", "approved", "active"] },
    },
    {
      $set: {
        status: "rejected",
        rejectionReason: input.rejectionReason ?? null,
        reviewedBy: new Types.ObjectId(adminId),
        reviewedAt: new Date(),
        isFeatured: false,
      },
    },
    { returnDocument: "after" }
  ).lean();

  if (!updated) {
    throw new AppError(409, "Listing has already been moderated");
  }

  await createNotificationSafe({
    userId: updated.sellerId.toString(),
    type: "listing_moderation",
    title: "Listing rejected",
    message: input.rejectionReason
      ? `Your listing "${updated.title}" was rejected: ${input.rejectionReason}`
      : `Your listing "${updated.title}" was rejected. Please review and resubmit.`,
    relatedId: updated._id.toString(),
    relatedType: "listing",
  });

  return toListingDTO(updated);
}

export async function removeListingByAdmin(
  listingId: string,
  adminId: string,
  input: RemoveListingInput
): Promise<ListingDTO> {
  if (!Types.ObjectId.isValid(listingId)) {
    throw new AppError(400, "Invalid listing ID");
  }

  const existing = await Listing.findById(new Types.ObjectId(listingId)).lean();
  if (!existing) {
    throw new AppError(404, "Listing not found");
  }

  if (existing.status === "removed") {
    throw new AppError(409, "Listing has already been removed");
  }

  if (existing.status === "sold") {
    throw new AppError(409, "Sold listings cannot be removed");
  }

  if (existing.status !== "approved" && existing.status !== "active") {
    throw new AppError(
      409,
      `Only published (approved or active) listings can be removed (current status: ${existing.status})`
    );
  }

  const activeOrderCount = await getDb()
    .collection(ORDERS_COLLECTION)
    .countDocuments({
      listingId: { $in: [new ObjectId(listingId), listingId] },
      status: { $in: ACTIVE_ORDER_STATUSES_LIST },
    });

  if (activeOrderCount > 0) {
    throw new AppError(
      409,
      `Cannot remove this listing while it has ${activeOrderCount} active ${activeOrderCount === 1 ? "order" : "orders"}. Resolve active orders first.`
    );
  }

  const updated = await Listing.findOneAndUpdate(
    { _id: existing._id, status: { $in: ["approved", "active"] } },
    {
      $set: {
        status: "removed",
        removalReason: input.removalReason,
        removedBy: new Types.ObjectId(adminId),
        removedAt: new Date(),
        isFeatured: false,
      },
    },
    { returnDocument: "after" }
  ).lean();

  if (!updated) {
    throw new AppError(
      409,
      "Listing could not be removed because its status has changed"
    );
  }

  await createNotificationSafe({
    userId: updated.sellerId.toString(),
    type: "listing_moderation",
    title: "Listing removed by admin",
    message: `Your listing "${updated.title}" was removed from AbarBazar: ${input.removalReason}`,
    relatedId: updated._id.toString(),
    relatedType: "listing",
  });

  return toListingDTO(updated);
}

export async function restoreListingByAdmin(
  listingId: string,
  adminId: string
): Promise<ListingDTO> {
  if (!Types.ObjectId.isValid(listingId)) {
    throw new AppError(400, "Invalid listing ID");
  }

  const existing = await Listing.findById(new Types.ObjectId(listingId)).lean();
  if (!existing) {
    throw new AppError(404, "Listing not found");
  }

  if (existing.status === "sold") {
    throw new AppError(409, "Sold listings cannot be restored");
  }

  if (existing.status !== "removed") {
    throw new AppError(
      409,
      `Only removed listings can be restored (current status: ${existing.status})`
    );
  }

  // Restore to pending so it requires explicit admin approval before going live.
  // Original removalReason, removedBy, and removedAt are preserved for history.
  const updated = await Listing.findOneAndUpdate(
    { _id: existing._id, status: "removed" },
    {
      $set: {
        status: "pending",
        isFeatured: false,
        restoredBy: new Types.ObjectId(adminId),
        restoredAt: new Date(),
      },
    },
    { returnDocument: "after" }
  ).lean();

  if (!updated) {
    throw new AppError(
      409,
      "Listing could not be restored because its status has changed"
    );
  }

  await createNotificationSafe({
    userId: updated.sellerId.toString(),
    type: "listing_moderation",
    title: "Listing restored for review",
    message: `Your listing "${updated.title}" has been restored and is awaiting admin approval before returning to the marketplace.`,
    relatedId: updated._id.toString(),
    relatedType: "listing",
  });

  return toListingDTO(updated);
}

export async function setListingFeatured(
  listingId: string,
  isFeatured: boolean
): Promise<ListingDTO> {
  if (!Types.ObjectId.isValid(listingId)) {
    throw new AppError(400, "Invalid listing ID");
  }

  const existing = await Listing.findById(new Types.ObjectId(listingId)).lean();
  if (!existing) {
    throw new AppError(404, "Listing not found");
  }

  if (
    isFeatured &&
    !PUBLIC_AVAILABLE_STATUSES.includes(existing.status)
  ) {
    throw new AppError(
      409,
      "Only approved or active listings can be featured"
    );
  }

  const updated = await Listing.findByIdAndUpdate(
    existing._id,
    { $set: { isFeatured } },
    { returnDocument: "after" }
  ).lean();

  if (!updated) {
    throw new AppError(404, "Listing not found");
  }

  return toListingDTO(updated);
}
