import type { Auth } from "../../../lib/auth.js";
import { ObjectId as MongoObjectId } from "mongodb";
import { Types } from "mongoose";
import { getDb } from "../../../config/db.js";
import { USER_COLLECTION } from "../../../constants/user.js";
import {
  FALLBACK_APPLICANT_USER,
  INITIAL_USERS,
  getUserSpecs,
} from "../specs/users.js";
import { mustNotBeNull } from "../helpers.js";
import type { SeedRunState, SeedUserSpec } from "../types.js";

const PENDING_APPLICANT_KEY = "seller_pending";
const FALLBACK_APPLICANT_KEY = FALLBACK_APPLICANT_USER.key;

export interface SeedUsersResult {
  pendingApplicantKey: string;
  fallbackApplicantCreated: boolean;
  warnings: string[];
  created: number;
}

async function ensureUser(
  auth: Auth,
  spec: SeedUserSpec,
  seedPassword: string
): Promise<{ id: Types.ObjectId; created: boolean }> {
  const usersCollection = getDb().collection(USER_COLLECTION);
  const existing = await usersCollection.findOne({ email: spec.email });

  if (existing) {
    // Preserve existing accounts without modifying or overwriting any field.
    return { id: new Types.ObjectId(existing._id.toString()), created: false };
  }

  const result = await auth.api.signUpEmail({
    body: {
      name: spec.name,
      email: spec.email,
      password: seedPassword,
    },
  });

  const userId = result.user.id;
  await usersCollection.updateOne(
    { _id: new MongoObjectId(userId) },
    {
      $set: {
        phone: spec.phone,
        address: spec.address,
        role: spec.role,
        sellerStatus: spec.sellerStatus ?? null,
        businessName: spec.businessName ?? null,
        businessDescription: spec.businessDescription ?? null,
        isBanned: false,
        emailVerified: true,
        updatedAt: new Date(),
      },
    }
  );

  return { id: new Types.ObjectId(userId), created: true };
}

export async function seedUsers(args: {
  auth: Auth;
  seedPassword: string;
  state: SeedRunState;
}): Promise<SeedUsersResult> {
  const { auth, seedPassword, state } = args;
  const warnings: string[] = [];
  const usersCollection = getDb().collection(USER_COLLECTION);

  const tanvirSpec = mustNotBeNull(
    INITIAL_USERS.find((user) => user.key === PENDING_APPLICANT_KEY),
    "pending applicant user spec"
  );
  const existingTanvir = await usersCollection.findOne({
    email: tanvirSpec.email,
  });

  let pendingApplicantKey = PENDING_APPLICANT_KEY;
  if (
    existingTanvir &&
    (existingTanvir.sellerStatus !== "pending" ||
      existingTanvir.role !== "user")
  ) {
    pendingApplicantKey = FALLBACK_APPLICANT_KEY;
    warnings.push(
      `Existing account ${tanvirSpec.email} has role="${String(existingTanvir.role)}" and sellerStatus="${String(existingTanvir.sellerStatus)}"; it was preserved unchanged, so fallback pending applicant ${FALLBACK_APPLICANT_USER.email} will be used instead.`
    );
  }

  const includeFallbackApplicant = pendingApplicantKey === FALLBACK_APPLICANT_KEY;
  const specs = getUserSpecs(includeFallbackApplicant);
  let createdCount = 0;

  for (const spec of specs) {
    const result = await ensureUser(auth, spec, seedPassword);
    state.users.set(spec.key, { id: result.id, created: result.created });
    if (result.created) {
      createdCount += 1;
    }
  }

  const fallbackRef = state.users.get(FALLBACK_APPLICANT_KEY);
  const fallbackApplicantCreated = fallbackRef?.created ?? false;

  if (fallbackRef) {
    const fallbackUser = await usersCollection.findOne({
      _id: new MongoObjectId(fallbackRef.id.toString()),
      email: FALLBACK_APPLICANT_USER.email,
    });
    if (fallbackUser && !fallbackApplicantCreated) {
      if (
        fallbackUser.role !== "user" ||
        fallbackUser.sellerStatus !== "pending"
      ) {
        warnings.push(
          `Existing fallback applicant ${FALLBACK_APPLICANT_USER.email} has role="${String(fallbackUser.role)}" and sellerStatus="${String(fallbackUser.sellerStatus)}"; it was preserved unchanged.`
        );
      }
    }
  }

  return {
    pendingApplicantKey,
    fallbackApplicantCreated,
    warnings,
    created: createdCount,
  };
}
