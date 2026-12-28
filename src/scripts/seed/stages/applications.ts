import { SellerApplication } from "../../../modules/sellers/sellerApplication.model.js";
import { atDaysAgo, mustNotBeNull } from "../helpers.js";
import { getApplicationSpecs } from "../specs/applications.js";
import type { SeedRunState } from "../types.js";

export async function seedApplications(
  state: SeedRunState,
  pendingApplicantKey: string,
  referenceNow: Date
): Promise<number> {
  const specs = getApplicationSpecs(pendingApplicantKey);
  const adminRef = mustNotBeNull(state.users.get("admin"), "admin user");
  let createdCount = 0;

  for (const spec of specs) {
    const userRef = mustNotBeNull(
      state.users.get(spec.userKey),
      `user ${spec.userKey} for application ${spec.key}`
    );

    const existing = await SellerApplication.findOne({
      userId: userRef.id,
      status: spec.status,
    }).lean();

    if (existing) {
      state.sellerApplications.set(spec.key, {
        id: existing._id,
        created: false,
      });
      continue;
    }

    const createdAt = atDaysAgo(referenceNow, spec.submittedDaysAgo, 9, 0);
    const reviewedAt =
      spec.reviewedDaysAgo !== null
        ? atDaysAgo(referenceNow, spec.reviewedDaysAgo, 10, 0)
        : null;

    const created = await SellerApplication.create({
      userId: userRef.id,
      businessName: spec.businessName,
      businessDescription: spec.businessDescription,
      nidOrDocument: spec.nidOrDocument,
      status: spec.status,
      rejectionReason: null,
      reviewedBy: spec.status === "approved" ? adminRef.id : null,
      reviewedAt,
    });

    // Backdate timestamps only on the document created in this operation.
    await SellerApplication.collection.updateOne(
      { _id: created._id },
      { $set: { createdAt, updatedAt: reviewedAt ?? createdAt } }
    );

    state.sellerApplications.set(spec.key, {
      id: created._id,
      created: true,
    });
    createdCount += 1;
  }

  return createdCount;
}
