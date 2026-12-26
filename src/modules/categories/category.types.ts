export interface CategoryDTO {
  id: string;
  name: string;
  slug: string;
  description: string;
  image: string | null;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export interface CreateCategoryInput {
  name: string;
  slug?: string | undefined;
  description?: string | undefined;
  image?: string | null | undefined;
  isActive?: boolean | undefined;
}

export interface UpdateCategoryInput {
  name?: string | undefined;
  slug?: string | undefined;
  description?: string | undefined;
  image?: string | null | undefined;
  isActive?: boolean | undefined;
}

export interface UpdateCategoryStatusInput {
  isActive: boolean;
}

export interface ListAdminCategoriesQuery {
  search?: string | undefined;
  isActive?: boolean | undefined;
}
