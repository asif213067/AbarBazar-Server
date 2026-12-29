import type { PaginationMeta } from "../../utils/sendResponse.js";
import type { PaymentMethod, PaymentRecordStatus } from "./payment.model.js";

export interface PaymentDTO {
  id: string;
  orderId: string;
  buyerId: string;
  transactionId: string;
  amount: number;
  currency: string;
  method: PaymentMethod;
  status: PaymentRecordStatus;
  gatewaySessionId: string | null;
  gatewayTransactionId: string | null;
  requiresManualReview: boolean;
  manualReviewReason: string | null;
  manualReviewRecordedAt: Date | null;
  manualReviewNotifiedAt: Date | null;
  refundReason: string | null;
  verifiedAt: Date | null;
  refundedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface InitiatePaymentInput {
  orderId: string;
}

export interface SslCommerzCallbackPayload {
  tran_id?: string | undefined;
  val_id?: string | undefined;
  status?: string | undefined;
  amount?: string | undefined;
  currency?: string | undefined;
  card_type?: string | undefined;
  bank_tran_id?: string | undefined;
}

export interface ListPaymentsQuery {
  page: number;
  limit: number;
  status?: PaymentRecordStatus | undefined;
  method?: PaymentMethod | undefined;
  search?: string | undefined;
  requiresManualReview?: boolean | undefined;
}

export interface RefundPaymentInput {
  reason?: string | undefined;
}

export interface PaginatedPaymentsResult {
  payments: PaymentDTO[];
  meta: PaginationMeta;
}
