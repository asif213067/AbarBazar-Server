export const USER_ROLES = ["admin", "user", "seller"] as const;
export type UserRole = (typeof USER_ROLES)[number];

export const SELLER_STATUSES = ["pending", "approved", "rejected"] as const;
export type SellerStatus = (typeof SELLER_STATUSES)[number];

export const USER_COLLECTION = "user";
export const SESSION_COLLECTION = "session";
