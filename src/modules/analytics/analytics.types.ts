export interface StatusCount {
  status: string;
  count: number;
}

export interface MonthlyRevenuePoint {
  year: number;
  month: number;
  label: string;
  revenue: number;
  transactions: number;
}

export interface MonthlyOrderPoint {
  year: number;
  month: number;
  label: string;
  orders: number;
  paidOrders: number;
  amount: number;
}

export interface PopularCategoryStat {
  categoryId: string;
  name: string;
  slug: string;
  listingCount: number;
  availableListings: number;
  totalViews: number;
}

export interface TopSellerStat {
  sellerId: string;
  name: string;
  businessName: string | null;
  totalOrders: number;
  totalRevenue: number;
}

export interface AdminOverviewAnalytics {
  users: {
    total: number;
    buyers: number;
    sellers: number;
    approvedSellers: number;
    pendingSellers: number;
    admins: number;
    banned: number;
  };
  listings: {
    total: number;
    totalViews: number;
    byStatus: Record<string, number>;
  };
  orders: {
    total: number;
    byStatus: Record<string, number>;
    byPaymentStatus: Record<string, number>;
  };
  revenue: {
    totalPaid: number;
    paidTransactions: number;
    totalRefunded: number;
    refundedTransactions: number;
  };
  sellerApplications: {
    total: number;
    byStatus: Record<string, number>;
  };
  reviews: {
    total: number;
    averageRating: number;
  };
}

export interface AdminListingsAnalytics {
  total: number;
  totalViews: number;
  featuredCount: number;
  byStatus: StatusCount[];
  byCondition: StatusCount[];
}

export interface AdminSellersAnalytics {
  applicationsByStatus: StatusCount[];
  topSellers: TopSellerStat[];
}

export interface SellerOverviewAnalytics {
  listings: {
    total: number;
    active: number;
    pending: number;
    rejected: number;
    sold: number;
    totalViews: number;
    byStatus: Record<string, number>;
  };
  orders: {
    total: number;
    paidOrders: number;
    byStatus: Record<string, number>;
  };
  revenue: {
    total: number;
    monthly: MonthlyRevenuePoint[];
  };
  reviews: {
    total: number;
    averageRating: number;
  };
}

export interface BuyerOverviewAnalytics {
  orders: {
    total: number;
    active: number;
    delivered: number;
    byStatus: Record<string, number>;
  };
  spending: {
    totalPaid: number;
    paidOrders: number;
    totalRefunded: number;
  };
  reviews: {
    total: number;
  };
}

export interface TrendRangeQuery {
  months: number;
}

export interface TopSellersQuery {
  limit: number;
}
