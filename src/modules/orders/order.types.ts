import type { PaginationMeta } from "../../utils/sendResponse.js";
import type { OrderStatus, PaymentStatus } from "./order.model.js";

export interface ShippingAddressInput {
  fullName: string;
  phone: string;
  addressLine: string;
  city: string;
  postalCode?: string | null | undefined;
  notes?: string | null | undefined;
}

export interface ShippingAddressDTO {
  fullName: string;
  phone: string;
  addressLine: string;
  city: string;
  postalCode: string | null;
  notes: string | null;
}

export interface OrderPartySummary {
  id: string;
  name: string;
  businessName?: string | null;
}

export interface OrderDTO {
  id: string;
  buyerId: string;
  sellerId: string;
  listingId: string;
  listingSnapshot: {
    title: string;
    price: number;
    imageUrl: string | null;
  };
  amount: number;
  status: OrderStatus;
  paymentStatus: PaymentStatus;
  shippingAddress: ShippingAddressDTO;
  shippedAt: Date | null;
  deliveredAt: Date | null;
  cancelledAt: Date | null;
  cancelledBy: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface OrderWithPartiesDTO extends OrderDTO {
  buyer: OrderPartySummary | null;
  seller: OrderPartySummary | null;
  paymentMethod?: string | null;
}

export interface CreateOrderInput {
  listingId: string;
  shippingAddress: ShippingAddressInput;
}

export type OrderSortOption =
  | "newest"
  | "oldest"
  | "amount_asc"
  | "amount_desc";

export interface ListOrdersQuery {
  page: number;
  limit: number;
  status?: OrderStatus | undefined;
  paymentStatus?: PaymentStatus | undefined;
  search?: string | undefined;
  sort?: OrderSortOption | undefined;
}

export interface PaginatedOrdersResult {
  orders: OrderWithPartiesDTO[];
  meta: PaginationMeta;
}
