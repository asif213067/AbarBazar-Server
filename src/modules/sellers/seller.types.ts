import type { SellerStatus, UserRole } from "../../constants/user.js";
import type { PaginationMeta } from "../../utils/sendResponse.js";

export interface SellerApplicationDTO {
  id: string;
  userId: string;
  businessName: string;
  businessDescription: string;
  nidOrDocument: string;
  status: SellerStatus;
  rejectionReason: string | null;
  reviewedBy: string | null;
  reviewedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface ApplicantSummary {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  sellerStatus: SellerStatus | null;
  isBanned: boolean;
}

export interface AdminSellerApplicationDTO extends SellerApplicationDTO {
  applicant: ApplicantSummary | null;
}

export interface SubmitSellerApplicationInput {
  businessName: string;
  businessDescription: string;
  nidOrDocument: string;
}

export interface ListSellerApplicationsQuery {
  page: number;
  limit: number;
  status?: SellerStatus | undefined;
}

export interface RejectSellerApplicationInput {
  rejectionReason?: string | undefined;
}

export interface PaginatedApplicationsResult {
  applications: AdminSellerApplicationDTO[];
  meta: PaginationMeta;
}
