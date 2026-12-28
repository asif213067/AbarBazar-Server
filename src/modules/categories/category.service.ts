import { ObjectId } from "mongodb";
import { Types } from "mongoose";
import { getDb } from "../../config/db.js";
import { AppError } from "../../utils/AppError.js";
import { Category, type ICategory } from "./category.model.js";
import type {
  CategoryDTO,
  CreateCategoryInput,
  ListAdminCategoriesQuery,
  UpdateCategoryInput,
} from "./category.types.js";

const LISTINGS_COLLECTION = "listings";

function toCategoryDTO(doc: ICategory & { _id: Types.ObjectId }): CategoryDTO {
  return {
    id: doc._id.toString(),
    name: doc.name,
    slug: doc.slug,
    description: doc.description,
    image: doc.image,
    isActive: doc.isActive,
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
  };
}

function slugify(value: string): string {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function isDuplicateKeyError(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code?: unknown }).code === 11000
  );
}

export async function listActiveCategories(): Promise<CategoryDTO[]> {
  const docs = await Category.find({ isActive: true })
    .sort({ name: 1 })
    .lean();

  return docs.map((doc) => toCategoryDTO(doc));
}

export async function listAdminCategories(
  query: ListAdminCategoriesQuery
): Promise<CategoryDTO[]> {
  const filter: Record<string, unknown> = {};

  if (query.isActive !== undefined) {
    filter.isActive = query.isActive;
  }

  if (query.search) {
    const pattern = new RegExp(escapeRegex(query.search), "i");
    filter.$or = [{ name: pattern }, { slug: pattern }];
  }

  const docs = await Category.find(filter).sort({ name: 1 }).lean();

  return docs.map((doc) => toCategoryDTO(doc));
}

export async function getActiveCategoryByIdOrSlug(
  identifier: string
): Promise<CategoryDTO> {
  const trimmed = identifier.trim();

  const doc = Types.ObjectId.isValid(trimmed)
    ? await Category.findOne({ _id: new Types.ObjectId(trimmed), isActive: true }).lean()
    : await Category.findOne({ slug: trimmed.toLowerCase(), isActive: true }).lean();

  if (!doc) {
    throw new AppError(404, "Category not found");
  }

  return toCategoryDTO(doc);
}

export async function createCategory(
  input: CreateCategoryInput
): Promise<CategoryDTO> {
  const resolvedSlug = input.slug ? slugify(input.slug) : slugify(input.name);
  if (resolvedSlug.length < 2) {
    throw new AppError(
      400,
      "Could not generate a valid slug from the category name. Please provide a slug."
    );
  }

  const existingDuplicate = await Category.findOne({
    $or: [{ name: input.name }, { slug: resolvedSlug }],
  })
    .collation({ locale: "en", strength: 2 })
    .lean();

  if (existingDuplicate) {
    if (existingDuplicate.slug === resolvedSlug) {
      throw new AppError(409, "A category with this slug already exists");
    }
    throw new AppError(409, "A category with this name already exists");
  }

  try {
    const created = await Category.create({
      name: input.name,
      slug: resolvedSlug,
      description: input.description ?? "",
      image: input.image ?? null,
      isActive: input.isActive ?? true,
    });

    return toCategoryDTO(created);
  } catch (error) {
    if (isDuplicateKeyError(error)) {
      throw new AppError(
        409,
        "A category with this name or slug already exists"
      );
    }
    throw error;
  }
}

export async function updateCategory(
  categoryId: string,
  input: UpdateCategoryInput
): Promise<CategoryDTO> {
  if (!Types.ObjectId.isValid(categoryId)) {
    throw new AppError(400, "Invalid category ID");
  }

  const objectId = new Types.ObjectId(categoryId);
  const existing = await Category.findById(objectId).lean();

  if (!existing) {
    throw new AppError(404, "Category not found");
  }

  const updateFields: Record<string, unknown> = {};

  if (input.name !== undefined) {
    updateFields.name = input.name;
  }
  if (input.description !== undefined) {
    updateFields.description = input.description;
  }
  if (input.image !== undefined) {
    updateFields.image = input.image;
  }
  if (input.isActive !== undefined) {
    updateFields.isActive = input.isActive;
  }

  let resolvedSlug: string | undefined;
  if (input.slug !== undefined) {
    resolvedSlug = slugify(input.slug);
    if (resolvedSlug.length < 2) {
      throw new AppError(400, "Invalid category slug");
    }
    updateFields.slug = resolvedSlug;
  } else if (input.name !== undefined && input.name !== existing.name) {
    resolvedSlug = slugify(input.name);
    if (resolvedSlug.length >= 2) {
      updateFields.slug = resolvedSlug;
    }
  }

  if (input.name !== undefined || resolvedSlug !== undefined) {
    const duplicateOr: Record<string, unknown>[] = [];
    if (input.name !== undefined) {
      duplicateOr.push({ name: input.name });
    }
    if (resolvedSlug !== undefined) {
      duplicateOr.push({ slug: resolvedSlug });
    }

    const conflict = await Category.findOne({
      _id: { $ne: objectId },
      $or: duplicateOr,
    })
      .collation({ locale: "en", strength: 2 })
      .lean();

    if (conflict) {
      if (resolvedSlug !== undefined && conflict.slug === resolvedSlug) {
        throw new AppError(409, "A category with this slug already exists");
      }
      throw new AppError(409, "A category with this name already exists");
    }
  }

  try {
    const updated = await Category.findByIdAndUpdate(
      objectId,
      { $set: updateFields },
      { returnDocument: "after", runValidators: true }
    ).lean();

    if (!updated) {
      throw new AppError(404, "Category not found");
    }

    return toCategoryDTO(updated);
  } catch (error) {
    if (isDuplicateKeyError(error)) {
      throw new AppError(
        409,
        "A category with this name or slug already exists"
      );
    }
    throw error;
  }
}

export async function updateCategoryStatus(
  categoryId: string,
  isActive: boolean
): Promise<CategoryDTO> {
  if (!Types.ObjectId.isValid(categoryId)) {
    throw new AppError(400, "Invalid category ID");
  }

  const updated = await Category.findByIdAndUpdate(
    new Types.ObjectId(categoryId),
    { $set: { isActive } },
    { returnDocument: "after" }
  ).lean();

  if (!updated) {
    throw new AppError(404, "Category not found");
  }

  return toCategoryDTO(updated);
}

export async function deleteCategory(categoryId: string): Promise<CategoryDTO> {
  if (!Types.ObjectId.isValid(categoryId)) {
    throw new AppError(400, "Invalid category ID");
  }

  const objectId = new Types.ObjectId(categoryId);
  const existing = await Category.findById(objectId).lean();

  if (!existing) {
    throw new AppError(404, "Category not found");
  }

  const statusCounts = await getDb()
    .collection(LISTINGS_COLLECTION)
    .aggregate<{ _id: string; count: number }>([
      {
        $match: {
          categoryId: { $in: [new ObjectId(categoryId), categoryId] },
        },
      },
      {
        $group: {
          _id: "$status",
          count: { $sum: 1 },
        },
      },
    ])
    .toArray();

  let pendingCount = 0;
  let approvedOrActiveCount = 0;
  let unknownBlockingCount = 0;

  for (const row of statusCounts) {
    if (row._id === "pending") {
      pendingCount += row.count;
    } else if (row._id === "approved" || row._id === "active") {
      approvedOrActiveCount += row.count;
    } else if (row._id !== "rejected" && row._id !== "sold") {
      unknownBlockingCount += row.count;
    }
  }

  const totalBlocking =
    pendingCount + approvedOrActiveCount + unknownBlockingCount;

  if (totalBlocking > 0) {
    const parts: string[] = [];
    if (pendingCount > 0) {
      parts.push(`${pendingCount} pending`);
    }
    if (approvedOrActiveCount > 0) {
      parts.push(`${approvedOrActiveCount} approved/active`);
    }
    if (unknownBlockingCount > 0) {
      parts.push(`${unknownBlockingCount} other active`);
    }

    const noun = totalBlocking === 1 ? "listing" : "listings";
    throw new AppError(
      409,
      `Cannot delete this category because it is still referenced by ${totalBlocking} ${noun} (${parts.join(", ")}). Only categories with no listings or only rejected/sold listings can be deleted. Deactivate it instead to hide it from the storefront.`
    );
  }

  const deleted = await Category.findByIdAndDelete(objectId).lean();
  if (!deleted) {
    throw new AppError(404, "Category not found");
  }

  return toCategoryDTO(deleted);
}
