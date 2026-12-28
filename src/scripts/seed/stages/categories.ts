import { Category } from "../../../modules/categories/category.model.js";
import { atDaysAgo } from "../helpers.js";
import { INITIAL_CATEGORIES } from "../specs/categories.js";
import type { SeedRunState } from "../types.js";

export async function seedCategories(
  state: SeedRunState,
  referenceNow: Date
): Promise<number> {
  let createdCount = 0;
  const seededAt = atDaysAgo(referenceNow, 60, 8, 0);

  for (const spec of INITIAL_CATEGORIES) {
    const existing = await Category.findOne({ slug: spec.slug }).lean();
    if (existing) {
      state.categories.set(spec.slug, {
        id: existing._id,
        created: false,
      });
      continue;
    }

    const created = await Category.create({
      name: spec.name,
      slug: spec.slug,
      description: spec.description,
      image: spec.image,
      isActive: true,
    });

    await Category.collection.updateOne(
      { _id: created._id },
      { $set: { createdAt: seededAt, updatedAt: seededAt } }
    );

    state.categories.set(spec.slug, {
      id: created._id,
      created: true,
    });
    createdCount += 1;
  }

  return createdCount;
}
