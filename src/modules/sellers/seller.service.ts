import { ObjectId, type Document } from "mongodb";
import { Types } from "mongoose";
import {
  SELLER_STATUSES,
  USER_COLLECTION,
  USER_ROLES,
  type SellerStatus,
  type UserRole,
} from "../../constants/user.js";
import { getDb } from "../../config/db.js";
import type { AuthenticatedUser } from "../../types/express.js";
import { AppError } from "../../utils/AppError.js";
import { createNotificationSafe } from "../notifications/notification.service.js";
import {
  SellerApplication,
  type ISellerApplication,
} from "./sellerApplication.model.js";
import type {
  AdminSellerApplicationDTO,
  ApplicantSummary,
  ListSellerApplicationsQuery,
  PaginatedApplicationsResult,
  RejectSellerApplicationInput,
  SellerApplicationDTO,
  SubmitSellerApplicationInput,
} from "./seller.types.js";

function toApplicationDTO(
  doc: ISellerApplication & { _id: Types.ObjectId }
): SellerApplicationDTO {
  return {
    id: doc._id.toString(),
    userId: doc.userId.toString(),
    businessName: doc.businessName,
    businessDescription: doc.businessDescription,
    nidOrDocument: doc.nidOrDocument,
    status: doc.status,
    rejectionReason: doc.rejectionReason ?? null,
    reviewedBy: doc.reviewedBy ? doc.reviewedBy.toString() : null,
    reviewedAt: doc.reviewedAt ?? null,
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
  };
}

function isValidRole(value: unknown): value is UserRole {
  return (
    typeof value === "string" &&
    (USER_ROLES as readonly string[]).includes(value)
  );
}

function isValidSellerStatus(value: unknown): value is SellerStatus {
  return (
    typeof value === "string" &&
    (SELLER_STATUSES as readonly string[]).includes(value)
  );
}

function toApplicantSummary(doc: Document): ApplicantSummary {
  return {
    id: String(doc._id),
    name: typeof doc.name === "string" ? doc.name : "",
    email: typeof doc.email === "string" ? doc.email : "",
    role: isValidRole(doc.role) ? doc.role : "user",
    sellerStatus: isValidSellerStatus(doc.sellerStatus)
      ? doc.sellerStatus
      : null,
    isBanned: Boolean(doc.isBanned),
  };
}

function isDuplicateKeyError(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code?: unknown }).code === 11000
  );
}

export async function submitSellerApplication(
  user: AuthenticatedUser,
  input: SubmitSellerApplicationInput
): Promise<SellerApplicationDTO> {
  if (user.role === "admin") {
    throw new AppError(400, "Admin accounts do not require seller applications");
  }

  if (user.role === "seller" && user.sellerStatus === "approved") {
    throw new AppError(409, "Your account is already an approved seller");
  }

  const userObjectId = new Types.ObjectId(user.id);

  const existingActiveOrApproved = await SellerApplication.findOne({
    userId: userObjectId,
    status: { $in: ["pending", "approved"] },
  }).lean();

  if (existingActiveOrApproved) {
    if (existingActiveOrApproved.status === "pending") {
      throw new AppError(
        409,
        "You already have a pending seller application awaiting review"
      );
    }

    throw new AppError(
      409,
      "Your seller application has already been approved"
    );
  }

  try {
    const created = await SellerApplication.create({
      userId: userObjectId,
      businessName: input.businessName,
      businessDescription: input.businessDescription,
      nidOrDocument: input.nidOrDocument,
      status: "pending",
    });

    await getDb()
      .collection(USER_COLLECTION)
      .updateOne(
        { _id: new ObjectId(user.id) },
        {
          $set: {
            sellerStatus: "pending",
            updatedAt: new Date(),
          },
        }
      );

    return toApplicationDTO(created);
  } catch (error) {
    if (isDuplicateKeyError(error)) {
      throw new AppError(
        409,
        "You already have a pending seller application awaiting review"
      );
    }
    throw error;
  }
}

export async function getMySellerApplications(
  userId: string
): Promise<SellerApplicationDTO[]> {
  if (!Types.ObjectId.isValid(userId)) {
    throw new AppError(400, "Invalid user ID");
  }

  const docs = await SellerApplication.find({
    userId: new Types.ObjectId(userId),
  })
    .sort({ createdAt: -1 })
    .lean();

  return docs.map((doc) => toApplicationDTO(doc));
}

export async function listSellerApplications(
  query: ListSellerApplicationsQuery
): Promise<PaginatedApplicationsResult> {
  const filter: Record<string, unknown> = {};
  if (query.status) {
    filter.status = query.status;
  }

  const skip = (query.page - 1) * query.limit;

  const [docs, total] = await Promise.all([
    SellerApplication.find(filter)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(query.limit)
      .lean(),
    SellerApplication.countDocuments(filter),
  ]);

  const userIds = [
    ...new Set(docs.map((doc) => doc.userId.toString())),
  ].map((id) => new ObjectId(id));

  const userDocs =
    userIds.length > 0
      ? await getDb()
          .collection(USER_COLLECTION)
          .find(
            { _id: { $in: userIds } },
            {
              projection: {
                name: 1,
                email: 1,
                role: 1,
                sellerStatus: 1,
                isBanned: 1,
              },
            }
          )
          .toArray()
      : [];

  const userMap = new Map<string, ApplicantSummary>(
    userDocs.map((userDoc) => [
      String(userDoc._id),
      toApplicantSummary(userDoc),
    ])
  );

  const applications: AdminSellerApplicationDTO[] = docs.map((doc) => ({
    ...toApplicationDTO(doc),
    applicant: userMap.get(doc.userId.toString()) ?? null,
  }));

  return {
    applications,
    meta: {
      page: query.page,
      limit: query.limit,
      total,
      totalPages: total === 0 ? 0 : Math.ceil(total / query.limit),
    },
  };
}

export async function approveSellerApplication(
  applicationId: string,
  adminId: string
): Promise<SellerApplicationDTO> {
  if (!Types.ObjectId.isValid(applicationId)) {
    throw new AppError(400, "Invalid application ID");
  }

  const appObjectId = new Types.ObjectId(applicationId);
  const adminObjectId = new Types.ObjectId(adminId);
  const existing = await SellerApplication.findById(appObjectId).lean();

  if (!existing) {
    throw new AppError(404, "Seller application not found");
  }

  if (existing.status !== "pending") {
    throw new AppError(
      409,
      `Seller application has already been ${existing.status}`
    );
  }

  const usersCollection = getDb().collection(USER_COLLECTION);
  const applicantUser = await usersCollection.findOne({
    _id: new ObjectId(existing.userId.toString()),
  });

  if (!applicantUser) {
    throw new AppError(404, "Applicant user account no longer exists");
  }

  if (applicantUser.role === "admin") {
    throw new AppError(400, "Admin accounts cannot be approved as sellers");
  }

  if (Boolean(applicantUser.isBanned)) {
    throw new AppError(
      400,
      "Banned user accounts cannot be approved as sellers"
    );
  }

  const reviewedAt = new Date();
  const updatedApp = await SellerApplication.findOneAndUpdate(
    { _id: appObjectId, status: "pending" },
    {
      $set: {
        status: "approved",
        rejectionReason: null,
        reviewedBy: adminObjectId,
        reviewedAt,
      },
    },
    { returnDocument: "after" }
  ).lean();

  if (!updatedApp) {
    throw new AppError(409, "Seller application has already been reviewed");
  }

  await usersCollection.updateOne(
    { _id: new ObjectId(existing.userId.toString()) },
    {
      $set: {
        role: "seller",
        sellerStatus: "approved",
        businessName: existing.businessName,
        businessDescription: existing.businessDescription,
        updatedAt: reviewedAt,
      },
    }
  );

  await createNotificationSafe({
    userId: existing.userId.toString(),
    type: "seller_application",
    title: "Seller application approved",
    message: `Congratulations! Your seller application for "${existing.businessName}" has been approved.`,
    relatedId: updatedApp._id.toString(),
    relatedType: "sellerApplication",
  });

  return toApplicationDTO(updatedApp);
}

export async function rejectSellerApplication(
  applicationId: string,
  adminId: string,
  input: RejectSellerApplicationInput
): Promise<SellerApplicationDTO> {
  if (!Types.ObjectId.isValid(applicationId)) {
    throw new AppError(400, "Invalid application ID");
  }

  const appObjectId = new Types.ObjectId(applicationId);
  const adminObjectId = new Types.ObjectId(adminId);
  const existing = await SellerApplication.findById(appObjectId).lean();

  if (!existing) {
    throw new AppError(404, "Seller application not found");
  }

  if (existing.status !== "pending") {
    throw new AppError(
      409,
      `Seller application has already been ${existing.status}`
    );
  }

  const reviewedAt = new Date();
  const updatedApp = await SellerApplication.findOneAndUpdate(
    { _id: appObjectId, status: "pending" },
    {
      $set: {
        status: "rejected",
        rejectionReason: input.rejectionReason ?? null,
        reviewedBy: adminObjectId,
        reviewedAt,
      },
    },
    { returnDocument: "after" }
  ).lean();

  if (!updatedApp) {
    throw new AppError(409, "Seller application has already been reviewed");
  }

  // Only update sellerStatus to "rejected"; never grant seller role.
  await getDb()
    .collection(USER_COLLECTION)
    .updateOne(
      { _id: new ObjectId(existing.userId.toString()) },
      {
        $set: {
          sellerStatus: "rejected",
          updatedAt: reviewedAt,
        },
      }
    );

  await createNotificationSafe({
    userId: existing.userId.toString(),
    type: "seller_application",
    title: "Seller application rejected",
    message: input.rejectionReason
      ? `Your seller application for "${existing.businessName}" was rejected: ${input.rejectionReason}`
      : `Your seller application for "${existing.businessName}" was rejected.`,
    relatedId: updatedApp._id.toString(),
    relatedType: "sellerApplication",
  });

  return toApplicationDTO(updatedApp);
}
