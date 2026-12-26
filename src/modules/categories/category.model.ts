import { Schema, model } from "mongoose";

export interface ICategory {
  name: string;
  slug: string;
  description: string;
  image: string | null;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const categorySchema = new Schema<ICategory>(
  {
    name: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 80,
    },
    slug: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
      minlength: 2,
      maxlength: 100,
    },
    description: {
      type: String,
      trim: true,
      maxlength: 500,
      default: "",
    },
    image: {
      type: String,
      trim: true,
      maxlength: 500,
      default: null,
    },
    isActive: {
      type: Boolean,
      default: true,
      required: true,
    },
  },
  {
    collection: "categories",
    timestamps: true,
    versionKey: false,
  }
);

categorySchema.index(
  { name: 1 },
  {
    unique: true,
    collation: { locale: "en", strength: 2 },
    name: "unique_category_name_ci",
  }
);

categorySchema.index(
  { slug: 1 },
  {
    unique: true,
    name: "unique_category_slug",
  }
);

categorySchema.index(
  { isActive: 1, name: 1 },
  {
    name: "categories_isActive_name_idx",
  }
);

export const Category = model<ICategory>("Category", categorySchema);
