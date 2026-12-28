import type { Types } from "mongoose";
import type { SellerStatus, UserRole } from "../../constants/user.js";
import type { IShippingAddress } from "../../modules/orders/order.model.js";
import type {
  ListingCondition,
  ListingStatus,
} from "../../modules/listings/listing.model.js";
import type { NotificationType } from "../../modules/notifications/notification.model.js";
import type {
  OrderStatus,
  PaymentStatus,
} from "../../modules/orders/order.model.js";
import type {
  PaymentMethod,
  PaymentRecordStatus,
} from "../../modules/payments/payment.model.js";
import type {
  RefundReason,
  RefundRequestStatus,
} from "../../modules/refunds/refund.model.js";

export interface SeedUserSpec {
  key: string;
  name: string;
  email: string;
  phone: string;
  address: string;
  role: UserRole;
  sellerStatus: SellerStatus | null;
  businessName: string | null;
  businessDescription: string | null;
}

export type BuyerShippingProfile = IShippingAddress;

export interface SeedCategorySpec {
  name: string;
  slug: string;
  description: string;
  image: string;
}

export interface SeedListingSpec {
  key: string;
  title: string;
  description: string;
  imageUrl: string;
  price: number;
  categorySlug: string;
  condition: ListingCondition;
  location: string;
  sellerKey: string;
  status: ListingStatus;
  isFeatured: boolean;
  views: number;
  listedDaysAgo: number;
  rejectionReason: string | null;
}

export interface SeedSellerApplicationSpec {
  key: string;
  userKey: string;
  businessName: string;
  businessDescription: string;
  nidOrDocument: string;
  status: "approved" | "pending";
  submittedDaysAgo: number;
  reviewedDaysAgo: number | null;
}

export interface SeedOrderSpec {
  key: string;
  legacyLookup: boolean;
  listingKey: string;
  buyerKey: string;
  sellerKey: string;
  amount: number;
  status: OrderStatus;
  paymentStatus: PaymentStatus;
  createdDaysAgo: number;
  shippedDaysAgo: number | null;
  deliveredDaysAgo: number | null;
  cancelledDaysAgo: number | null;
  cancelledBy: "buyer" | "admin" | null;
}

export interface SeedPaymentSpec {
  orderKey: string;
  transactionId: string;
  method: PaymentMethod;
  status: PaymentRecordStatus;
  verifiedDaysAgo: number | null;
  refundedDaysAgo: number | null;
  refundReason: string | null;
}

export interface SeedRefundSpec {
  key: string;
  orderKey: string;
  reason: RefundReason;
  explanation: string;
  status: RefundRequestStatus;
  createdDaysAgo: number;
  reviewedDaysAgo: number | null;
  adminNote: string | null;
}

export interface SeedReviewSpec {
  orderKey: string;
  rating: number;
  comment: string;
  createdDaysAgo: number;
}

export interface SeedWishlistSpec {
  userKey: string;
  listingKey: string;
  addedDaysAgo: number;
}

export type NotificationRelatedKind =
  | "order"
  | "listing"
  | "refundRequest"
  | "sellerApplication"
  | "none";

export interface SeedNotificationSpec {
  key: string;
  recipientKey: string;
  type: NotificationType;
  title: string;
  message: string;
  relatedKind: NotificationRelatedKind;
  relatedKey: string | null;
  createdDaysAgo: number;
  createdHour: number;
  isRead: boolean;
}

export interface SeedRef {
  id: Types.ObjectId;
  created: boolean;
}

export interface SeedRunState {
  users: Map<string, SeedRef>;
  sellerApplications: Map<string, SeedRef>;
  categories: Map<string, SeedRef>;
  listings: Map<string, SeedRef>;
  orders: Map<string, SeedRef>;
  payments: Map<string, SeedRef>;
  refunds: Map<string, SeedRef>;
  reviews: Map<string, SeedRef>;
  wishlists: Map<string, SeedRef>;
  notifications: Map<string, SeedRef>;
}

export interface SeedStageResult {
  created: number;
  warnings: string[];
  skippedKeys: string[];
}

export interface SeedRunResult {
  created: {
    users: number;
    sellerApplications: number;
    categories: number;
    listings: number;
    orders: number;
    payments: number;
    refunds: number;
    reviews: number;
    wishlists: number;
    notifications: number;
  };
  pendingApplicantKey: string;
  fallbackApplicantCreated: boolean;
  warnings: string[];
  skipped: {
    orders: string[];
    payments: string[];
    wishlists: string[];
    notifications: string[];
  };
}
