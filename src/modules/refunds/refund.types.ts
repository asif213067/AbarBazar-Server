import type { PaginationMeta } from "../../utils/sendResponse.js";
import type { PaymentMethod } from "../payments/payment.model.js";
import type {
  RefundReason,
  RefundRequestStatus,
} from "./refund.model.js";

export interface RefundRequestDTO {
  id: string;
  orderId: string;
  paymentId: string;
  buyerId: string;
  sellerId: string;
  amount: number;
  currency: string;
  paymentMethod: PaymentMethod;
  reason: RefundReason;
  explanation: string | null;
  status: RefundRequestStatus;
  adminId: string | null;
  adminNote: string | null;
  reviewedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface RefundRequestWithDetailsDTO extends RefundRequestDTO {
  order: {
    id: string;
    status: string;
    paymentStatus: string;
    listingTitle: string;
    listingImageUrl: string | null;
  } | null;
  payment: {
    id: string;
    transactionId: string;
    status: string;
    method: PaymentMethod;
  } | null;
  buyer: {
    id: string;
    name: string;
    email: string;
  } | null;
  seller: {
    id: string;
    name: string;
    businessName: string | null;
  } | null;
}

export interface CreateRefundRequestInput {
  orderId: string;
  reason: RefundReason;
  explanation?: string | undefined;
}

export interface AdminRefundDecisionInput {
  adminNote?: string | undefined;
}

export interface ListRefundRequestsQuery {
  page: number;
  limit: number;
  status?: RefundRequestStatus | undefined;
}

export interface PaginatedRefundRequestsResult {
  refundRequests: RefundRequestWithDetailsDTO[];
  meta: PaginationMeta;
}
