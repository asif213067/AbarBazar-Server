import { ObjectId, type Document, type Filter } from "mongodb";
import {
  SELLER_STATUSES,
  SESSION_COLLECTION,
  USER_COLLECTION,
  USER_ROLES,
  type SellerStatus,
  type UserRole,
} from "../../constants/user.js";
import { getDb } from "../../config/db.js";
import { AppError } from "../../utils/AppError.js";
import type {
  ListUsersQuery,
  PaginatedUsersResult,
  PublicUser,
  UpdateProfileInput,
} from "./user.types.js";

function isValidRole(value: unknown): value is UserRole {
  return typeof value === "string" && (USER_ROLES as readonly string[]).includes(value);
}

function isValidSellerStatus(value: unknown): value is SellerStatus {
  return (
    typeof value === "string" &&
    (SELLER_STATUSES as readonly string[]).includes(value)
  );
}

function toPublicUser(doc: Document): PublicUser {
  const createdAt =
    doc.createdAt instanceof Date ? doc.createdAt : new Date(String(doc.createdAt ?? Date.now()));
  const updatedAt =
    doc.updatedAt instanceof Date ? doc.updatedAt : createdAt;

  return {
    id: String(doc._id),
    name: typeof doc.name === "string" ? doc.name : "",
    email: typeof doc.email === "string" ? doc.email : "",
    emailVerified: Boolean(doc.emailVerified),
    image: typeof doc.image === "string" ? doc.image : null,
    profileImage: typeof doc.profileImage === "string" ? doc.profileImage : null,
    phone: typeof doc.phone === "string" ? doc.phone : null,
    address: typeof doc.address === "string" ? doc.address : null,
    role: isValidRole(doc.role) ? doc.role : "user",
    sellerStatus: isValidSellerStatus(doc.sellerStatus) ? doc.sellerStatus : null,
    businessName: typeof doc.businessName === "string" ? doc.businessName : null,
    businessDescription:
      typeof doc.businessDescription === "string" ? doc.businessDescription : null,
    isBanned: Boolean(doc.isBanned),
    createdAt,
    updatedAt,
  };
}

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function parseObjectId(id: string): ObjectId | null {
  if (!ObjectId.isValid(id)) {
    return null;
  }

  return new ObjectId(id);
}

function getUsersCollection() {
  return getDb().collection(USER_COLLECTION);
}

export async function getUserById(id: string): Promise<PublicUser | null> {
  const objectId = parseObjectId(id);
  if (!objectId) {
    return null;
  }

  const doc = await getUsersCollection().findOne({ _id: objectId });
  return doc ? toPublicUser(doc) : null;
}

export async function getRequiredUserById(id: string): Promise<PublicUser> {
  const user = await getUserById(id);
  if (!user) {
    throw new AppError(404, "User not found");
  }

  return user;
}

export async function updateOwnProfile(
  userId: string,
  input: UpdateProfileInput
): Promise<PublicUser> {
  const objectId = parseObjectId(userId);
  if (!objectId) {
    throw new AppError(400, "Invalid user ID");
  }

  const updateFields: Record<string, unknown> = {
    updatedAt: new Date(),
  };

  if (input.name !== undefined) {
    updateFields.name = input.name;
  }
  if (input.phone !== undefined) {
    updateFields.phone = input.phone;
  }
  if (input.address !== undefined) {
    updateFields.address = input.address;
  }
  if (input.profileImage !== undefined) {
    updateFields.profileImage = input.profileImage;
  }

  const updated = await getUsersCollection().findOneAndUpdate(
    { _id: objectId },
    { $set: updateFields },
    { returnDocument: "after" }
  );

  if (!updated) {
    throw new AppError(404, "User not found");
  }

  return toPublicUser(updated);
}

export async function listUsers(
  query: ListUsersQuery
): Promise<PaginatedUsersResult> {
  const filter: Filter<Document> = {};

  if (query.role) {
    if (query.role === "user") {
      filter.$or = [{ role: "user" }, { role: { $exists: false } }];
    } else {
      filter.role = query.role;
    }
  }

  if (query.sellerStatus) {
    filter.sellerStatus = query.sellerStatus;
  }

  if (query.isBanned !== undefined) {
    filter.isBanned = query.isBanned
      ? true
      : { $ne: true };
  }

  if (query.search) {
    const safePattern = new RegExp(escapeRegex(query.search), "i");
    const searchOr: Filter<Document>[] = [
      { name: safePattern },
      { email: safePattern },
    ];

    if (filter.$or) {
      const existingOr = filter.$or;
      delete filter.$or;
      filter.$and = [{ $or: existingOr }, { $or: searchOr }];
    } else {
      filter.$or = searchOr;
    }
  }

  const collection = getUsersCollection();
  const skip = (query.page - 1) * query.limit;

  const [docs, total] = await Promise.all([
    collection
      .find(filter)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(query.limit)
      .toArray(),
    collection.countDocuments(filter),
  ]);

  return {
    users: docs.map(toPublicUser),
    meta: {
      page: query.page,
      limit: query.limit,
      total,
      totalPages: total === 0 ? 0 : Math.ceil(total / query.limit),
    },
  };
}

export async function banUser(
  targetUserId: string,
  actorAdminId: string
): Promise<PublicUser> {
  if (targetUserId === actorAdminId) {
    throw new AppError(400, "Admins cannot ban their own account");
  }

  const objectId = parseObjectId(targetUserId);
  if (!objectId) {
    throw new AppError(400, "Invalid user ID");
  }

  const targetUser = await getRequiredUserById(targetUserId);
  if (targetUser.role === "admin") {
    throw new AppError(403, "Admin accounts cannot be banned");
  }

  const updated = await getUsersCollection().findOneAndUpdate(
    { _id: objectId },
    { $set: { isBanned: true, updatedAt: new Date() } },
    { returnDocument: "after" }
  );

  if (!updated) {
    throw new AppError(404, "User not found");
  }

  await getDb()
    .collection(SESSION_COLLECTION)
    .deleteMany({
      userId: { $in: [objectId, targetUserId] },
    });

  return toPublicUser(updated);
}

export async function unbanUser(targetUserId: string): Promise<PublicUser> {
  const objectId = parseObjectId(targetUserId);
  if (!objectId) {
    throw new AppError(400, "Invalid user ID");
  }

  const updated = await getUsersCollection().findOneAndUpdate(
    { _id: objectId },
    { $set: { isBanned: false, updatedAt: new Date() } },
    { returnDocument: "after" }
  );

  if (!updated) {
    throw new AppError(404, "User not found");
  }

  return toPublicUser(updated);
}

export async function promoteUserToSeller(
  targetUserId: string
): Promise<PublicUser> {
  const objectId = parseObjectId(targetUserId);
  if (!objectId) {
    throw new AppError(400, "Invalid user ID");
  }

  const targetUser = await getRequiredUserById(targetUserId);

  if (targetUser.role === "admin") {
    throw new AppError(400, "Admin accounts cannot be promoted to seller");
  }

  if (targetUser.isBanned) {
    throw new AppError(400, "Banned users cannot be promoted to seller");
  }

  const updated = await getUsersCollection().findOneAndUpdate(
    { _id: objectId },
    {
      $set: {
        role: "seller",
        sellerStatus: "approved",
        updatedAt: new Date(),
      },
    },
    { returnDocument: "after" }
  );

  if (!updated) {
    throw new AppError(404, "User not found");
  }

  return toPublicUser(updated);
}
