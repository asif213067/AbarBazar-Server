import type { SellerStatus, UserRole } from "../../constants/user.js";
import type { AuthenticatedUser } from "../../types/express.js";
import type { PaginationMeta } from "../../utils/sendResponse.js";

export type PublicUser = AuthenticatedUser;

export interface UpdateProfileInput {
  name?: string | undefined;
  phone?: string | null | undefined;
  address?: string | null | undefined;
  profileImage?: string | null | undefined;
}

export interface ListUsersQuery {
  page: number;
  limit: number;
  search?: string | undefined;
  role?: UserRole | undefined;
  sellerStatus?: SellerStatus | undefined;
  isBanned?: boolean | undefined;
}

export interface PaginatedUsersResult {
  users: PublicUser[];
  meta: PaginationMeta;
}
