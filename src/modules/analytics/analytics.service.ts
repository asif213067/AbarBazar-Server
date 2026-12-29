import { Types } from "mongoose";
import { getDb } from "../../config/db.js";
import { USER_COLLECTION } from "../../constants/user.js";
import {
  Listing,
  LISTING_STATUSES,
  PUBLIC_AVAILABLE_STATUSES,
} from "../listings/listing.model.js";
import { Order, ORDER_STATUSES, PAYMENT_STATUSES } from "../orders/order.model.js";
import { Payment } from "../payments/payment.model.js";
import { Review } from "../reviews/review.model.js";
import { SellerApplication } from "../sellers/sellerApplication.model.js";
import type {
  AdminListingsAnalytics,
  AdminOverviewAnalytics,
  AdminSellersAnalytics,
  BuyerOverviewAnalytics,
  MonthlyOrderPoint,
  MonthlyRevenuePoint,
  PopularCategoryStat,
  SellerOverviewAnalytics,
  StatusCount,
} from "./analytics.types.js";

function toStatusMap(
  rows: Array<{ _id: string | null; count: number }>,
  defaults: readonly string[]
): Record<string, number> {
  const result: Record<string, number> = {};
  for (const key of defaults) {
    result[key] = 0;
  }
  for (const row of rows) {
    if (typeof row._id === "string" && row._id.length > 0) {
      result[row._id] = row.count;
    }
  }
  return result;
}

function getStartDateForMonths(months: number): Date {
  const now = new Date();
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - (months - 1), 1));
}

function formatMonthLabel(year: number, month: number): string {
  return `${year}-${String(month).padStart(2, "0")}`;
}

export async function getAdminOverviewAnalytics(): Promise<AdminOverviewAnalytics> {
  const usersCollection = getDb().collection(USER_COLLECTION);

  const [
    userFacet,
    listingFacet,
    orderFacet,
    paymentStats,
    applicationStats,
    reviewStats,
  ] = await Promise.all([
    usersCollection
      .aggregate<{
        totals: Array<{
          total: number;
          buyers: number;
          sellers: number;
          approvedSellers: number;
          pendingSellers: number;
          admins: number;
          banned: number;
        }>;
      }>([
        {
          $group: {
            _id: null,
            total: { $sum: 1 },
            buyers: {
              $sum: {
                $cond: [
                  {
                    $or: [
                      { $eq: ["$role", "user"] },
                      { $not: ["$role"] },
                    ],
                  },
                  1,
                  0,
                ],
              },
            },
            sellers: { $sum: { $cond: [{ $eq: ["$role", "seller"] }, 1, 0] } },
            approvedSellers: {
              $sum: {
                $cond: [
                  {
                    $and: [
                      { $eq: ["$role", "seller"] },
                      { $eq: ["$sellerStatus", "approved"] },
                    ],
                  },
                  1,
                  0,
                ],
              },
            },
            pendingSellers: {
              $sum: {
                $cond: [{ $eq: ["$sellerStatus", "pending"] }, 1, 0],
              },
            },
            admins: { $sum: { $cond: [{ $eq: ["$role", "admin"] }, 1, 0] } },
            banned: { $sum: { $cond: [{ $eq: ["$isBanned", true] }, 1, 0] } },
          },
        },
        { $project: { _id: 0 } },
      ])
      .toArray()
      .then((rows) => ({ totals: rows as unknown as Array<{
        total: number;
        buyers: number;
        sellers: number;
        approvedSellers: number;
        pendingSellers: number;
        admins: number;
        banned: number;
      }> })),

    Listing.aggregate<{
      totals: Array<{ total: number; totalViews: number }>;
      byStatus: Array<{ _id: string; count: number }>;
    }>([
      {
        $facet: {
          totals: [
            {
              $group: {
                _id: null,
                total: { $sum: 1 },
                totalViews: { $sum: "$views" },
              },
            },
            { $project: { _id: 0 } },
          ],
          byStatus: [
            { $group: { _id: "$status", count: { $sum: 1 } } },
          ],
        },
      },
    ]),

    Order.aggregate<{
      totals: Array<{ total: number }>;
      byStatus: Array<{ _id: string; count: number }>;
      byPaymentStatus: Array<{ _id: string; count: number }>;
    }>([
      {
        $facet: {
          totals: [{ $count: "total" }],
          byStatus: [{ $group: { _id: "$status", count: { $sum: 1 } } }],
          byPaymentStatus: [
            { $group: { _id: "$paymentStatus", count: { $sum: 1 } } },
          ],
        },
      },
    ]),

    Payment.aggregate<{
      _id: string;
      totalAmount: number;
      count: number;
    }>([
      { $match: { status: { $in: ["paid", "refunded"] } } },
      {
        $group: {
          _id: "$status",
          totalAmount: { $sum: "$amount" },
          count: { $sum: 1 },
        },
      },
    ]),

    SellerApplication.aggregate<{ _id: string; count: number }>([
      { $group: { _id: "$status", count: { $sum: 1 } } },
    ]),

    Review.aggregate<{ total: number; averageRating: number }>([
      {
        $group: {
          _id: null,
          total: { $sum: 1 },
          averageRating: { $avg: "$rating" },
        },
      },
      {
        $project: {
          _id: 0,
          total: 1,
          averageRating: { $round: ["$averageRating", 2] },
        },
      },
    ]),
  ]);

  const userTotals = userFacet.totals[0] ?? {
    total: 0,
    buyers: 0,
    sellers: 0,
    approvedSellers: 0,
    pendingSellers: 0,
    admins: 0,
    banned: 0,
  };

  const listingTotals = listingFacet[0]?.totals[0] ?? {
    total: 0,
    totalViews: 0,
  };
  const listingByStatus = toStatusMap(
    listingFacet[0]?.byStatus ?? [],
    LISTING_STATUSES
  );

  const orderTotal = orderFacet[0]?.totals[0]?.total ?? 0;
  const orderByStatus = toStatusMap(
    orderFacet[0]?.byStatus ?? [],
    ORDER_STATUSES
  );
  const orderByPaymentStatus = toStatusMap(
    orderFacet[0]?.byPaymentStatus ?? [],
    PAYMENT_STATUSES
  );

  const paidRow = paymentStats.find((r) => r._id === "paid");
  const refundedRow = paymentStats.find((r) => r._id === "refunded");

  const appByStatus = toStatusMap(applicationStats, [
    "pending",
    "approved",
    "rejected",
  ]);
  const appTotal = Object.values(appByStatus).reduce((sum, n) => sum + n, 0);

  const reviewSummary = reviewStats[0] ?? { total: 0, averageRating: 0 };

  return {
    users: userTotals,
    listings: {
      total: listingTotals.total,
      totalViews: listingTotals.totalViews,
      byStatus: listingByStatus,
    },
    orders: {
      total: orderTotal,
      byStatus: orderByStatus,
      byPaymentStatus: orderByPaymentStatus,
    },
    revenue: {
      totalPaid: Number((paidRow?.totalAmount ?? 0).toFixed(2)),
      paidTransactions: paidRow?.count ?? 0,
      totalRefunded: Number((refundedRow?.totalAmount ?? 0).toFixed(2)),
      refundedTransactions: refundedRow?.count ?? 0,
    },
    sellerApplications: {
      total: appTotal,
      byStatus: appByStatus,
    },
    reviews: reviewSummary,
  };
}

export async function getAdminRevenueTrends(
  months: number
): Promise<MonthlyRevenuePoint[]> {
  const startDate = getStartDateForMonths(months);

  const rows = await Payment.aggregate<{
    year: number;
    month: number;
    revenue: number;
    transactions: number;
  }>([
    {
      $match: {
        status: "paid",
        createdAt: { $gte: startDate },
      },
    },
    {
      $group: {
        _id: {
          year: { $year: "$createdAt" },
          month: { $month: "$createdAt" },
        },
        revenue: { $sum: "$amount" },
        transactions: { $sum: 1 },
      },
    },
    { $sort: { "_id.year": 1, "_id.month": 1 } },
    {
      $project: {
        _id: 0,
        year: "$_id.year",
        month: "$_id.month",
        revenue: { $round: ["$revenue", 2] },
        transactions: 1,
      },
    },
  ]);

  return rows.map((row) => ({
    ...row,
    label: formatMonthLabel(row.year, row.month),
  }));
}

export async function getAdminOrderTrends(
  months: number
): Promise<MonthlyOrderPoint[]> {
  const startDate = getStartDateForMonths(months);

  const rows = await Order.aggregate<{
    year: number;
    month: number;
    orders: number;
    paidOrders: number;
    amount: number;
  }>([
    { $match: { createdAt: { $gte: startDate } } },
    {
      $group: {
        _id: {
          year: { $year: "$createdAt" },
          month: { $month: "$createdAt" },
        },
        orders: { $sum: 1 },
        paidOrders: {
          $sum: { $cond: [{ $eq: ["$paymentStatus", "paid"] }, 1, 0] },
        },
        amount: { $sum: "$amount" },
      },
    },
    { $sort: { "_id.year": 1, "_id.month": 1 } },
    {
      $project: {
        _id: 0,
        year: "$_id.year",
        month: "$_id.month",
        orders: 1,
        paidOrders: 1,
        amount: { $round: ["$amount", 2] },
      },
    },
  ]);

  return rows.map((row) => ({
    ...row,
    label: formatMonthLabel(row.year, row.month),
  }));
}

export async function getAdminListingsAnalytics(): Promise<AdminListingsAnalytics> {
  const [facet] = await Listing.aggregate<{
    totals: Array<{ total: number; totalViews: number; featuredCount: number }>;
    byStatus: StatusCount[];
    byCondition: StatusCount[];
  }>([
    {
      $facet: {
        totals: [
          {
            $group: {
              _id: null,
              total: { $sum: 1 },
              totalViews: { $sum: "$views" },
              featuredCount: {
                $sum: { $cond: [{ $eq: ["$isFeatured", true] }, 1, 0] },
              },
            },
          },
          { $project: { _id: 0 } },
        ],
        byStatus: [
          { $group: { _id: "$status", count: { $sum: 1 } } },
          { $project: { _id: 0, status: "$_id", count: 1 } },
          { $sort: { count: -1 } },
        ],
        byCondition: [
          { $group: { _id: "$condition", count: { $sum: 1 } } },
          { $project: { _id: 0, status: "$_id", count: 1 } },
          { $sort: { count: -1 } },
        ],
      },
    },
  ]);

  const totals = facet?.totals[0] ?? {
    total: 0,
    totalViews: 0,
    featuredCount: 0,
  };

  return {
    total: totals.total,
    totalViews: totals.totalViews,
    featuredCount: totals.featuredCount,
    byStatus: facet?.byStatus ?? [],
    byCondition: facet?.byCondition ?? [],
  };
}

export async function getPopularCategoriesAnalytics(): Promise<
  PopularCategoryStat[]
> {
  return Listing.aggregate<PopularCategoryStat>([
    {
      $group: {
        _id: "$categoryId",
        listingCount: { $sum: 1 },
        availableListings: {
          $sum: {
            $cond: [{ $in: ["$status", PUBLIC_AVAILABLE_STATUSES] }, 1, 0],
          },
        },
        totalViews: { $sum: "$views" },
      },
    },
    {
      $lookup: {
        from: "categories",
        localField: "_id",
        foreignField: "_id",
        as: "category",
      },
    },
    { $unwind: { path: "$category", preserveNullAndEmptyArrays: true } },
    { $sort: { listingCount: -1, totalViews: -1 } },
    {
      $project: {
        _id: 0,
        categoryId: { $toString: "$_id" },
        name: { $ifNull: ["$category.name", "Unknown"] },
        slug: { $ifNull: ["$category.slug", ""] },
        listingCount: 1,
        availableListings: 1,
        totalViews: 1,
      },
    },
  ]);
}

export async function getAdminSellersAnalytics(
  limit: number
): Promise<AdminSellersAnalytics> {
  const [applicationsByStatus, topSellers] = await Promise.all([
    SellerApplication.aggregate<StatusCount>([
      { $group: { _id: "$status", count: { $sum: 1 } } },
      { $project: { _id: 0, status: "$_id", count: 1 } },
      { $sort: { count: -1 } },
    ]),
    Order.aggregate<{
      sellerId: string;
      name: string;
      businessName: string | null;
      totalOrders: number;
      totalRevenue: number;
    }>([
      {
        $match: {
          paymentStatus: "paid",
          status: { $nin: ["cancelled", "refunded"] },
        },
      },
      {
        $group: {
          _id: "$sellerId",
          totalOrders: { $sum: 1 },
          totalRevenue: { $sum: "$amount" },
        },
      },
      { $sort: { totalRevenue: -1, totalOrders: -1 } },
      { $limit: limit },
      {
        $lookup: {
          from: USER_COLLECTION,
          localField: "_id",
          foreignField: "_id",
          as: "seller",
        },
      },
      { $unwind: { path: "$seller", preserveNullAndEmptyArrays: true } },
      {
        $project: {
          _id: 0,
          sellerId: { $toString: "$_id" },
          name: { $ifNull: ["$seller.name", "Unknown"] },
          businessName: { $ifNull: ["$seller.businessName", null] },
          totalOrders: 1,
          totalRevenue: { $round: ["$totalRevenue", 2] },
        },
      },
    ]),
  ]);

  return {
    applicationsByStatus,
    topSellers,
  };
}

export async function getSellerOverviewAnalytics(
  sellerId: string,
  months: number
): Promise<SellerOverviewAnalytics> {
  const sellerObjectId = new Types.ObjectId(sellerId);
  const startDate = getStartDateForMonths(months);

  const [listingFacet, orderFacet, monthlyRevenueRows, reviewStats] =
    await Promise.all([
      Listing.aggregate<{
        totals: Array<{ total: number; totalViews: number }>;
        byStatus: Array<{ _id: string; count: number }>;
      }>([
        { $match: { sellerId: sellerObjectId } },
        {
          $facet: {
            totals: [
              {
                $group: {
                  _id: null,
                  total: { $sum: 1 },
                  totalViews: { $sum: "$views" },
                },
              },
              { $project: { _id: 0 } },
            ],
            byStatus: [{ $group: { _id: "$status", count: { $sum: 1 } } }],
          },
        },
      ]),

      Order.aggregate<{
        totals: Array<{
          total: number;
          paidOrders: number;
          totalRevenue: number;
        }>;
        byStatus: Array<{ _id: string; count: number }>;
      }>([
        { $match: { sellerId: sellerObjectId } },
        {
          $facet: {
            totals: [
              {
                $group: {
                  _id: null,
                  total: { $sum: 1 },
                  paidOrders: {
                    $sum: {
                      $cond: [
                        {
                          $and: [
                            { $eq: ["$paymentStatus", "paid"] },
                            {
                              $not: [
                                { $in: ["$status", ["cancelled", "refunded"]] },
                              ],
                            },
                          ],
                        },
                        1,
                        0,
                      ],
                    },
                  },
                  totalRevenue: {
                    $sum: {
                      $cond: [
                        {
                          $and: [
                            { $eq: ["$paymentStatus", "paid"] },
                            {
                              $not: [
                                { $in: ["$status", ["cancelled", "refunded"]] },
                              ],
                            },
                          ],
                        },
                        "$amount",
                        0,
                      ],
                    },
                  },
                },
              },
              { $project: { _id: 0 } },
            ],
            byStatus: [{ $group: { _id: "$status", count: { $sum: 1 } } }],
          },
        },
      ]),

      Order.aggregate<{
        year: number;
        month: number;
        revenue: number;
        transactions: number;
      }>([
        {
          $match: {
            sellerId: sellerObjectId,
            paymentStatus: "paid",
            status: { $nin: ["cancelled", "refunded"] },
            createdAt: { $gte: startDate },
          },
        },
        {
          $group: {
            _id: {
              year: { $year: "$createdAt" },
              month: { $month: "$createdAt" },
            },
            revenue: { $sum: "$amount" },
            transactions: { $sum: 1 },
          },
        },
        { $sort: { "_id.year": 1, "_id.month": 1 } },
        {
          $project: {
            _id: 0,
            year: "$_id.year",
            month: "$_id.month",
            revenue: { $round: ["$revenue", 2] },
            transactions: 1,
          },
        },
      ]),

      Review.aggregate<{ total: number; averageRating: number }>([
        { $match: { sellerId: sellerObjectId } },
        {
          $group: {
            _id: null,
            total: { $sum: 1 },
            averageRating: { $avg: "$rating" },
          },
        },
        {
          $project: {
            _id: 0,
            total: 1,
            averageRating: { $round: ["$averageRating", 2] },
          },
        },
      ]),
    ]);

  const listingTotals = listingFacet[0]?.totals[0] ?? {
    total: 0,
    totalViews: 0,
  };
  const listingByStatus = toStatusMap(
    listingFacet[0]?.byStatus ?? [],
    LISTING_STATUSES
  );

  const orderTotals = orderFacet[0]?.totals[0] ?? {
    total: 0,
    paidOrders: 0,
    totalRevenue: 0,
  };
  const orderByStatus = toStatusMap(
    orderFacet[0]?.byStatus ?? [],
    ORDER_STATUSES
  );

  const reviewSummary = reviewStats[0] ?? { total: 0, averageRating: 0 };

  return {
    listings: {
      total: listingTotals.total,
      active:
        (listingByStatus.approved ?? 0) + (listingByStatus.active ?? 0),
      pending: listingByStatus.pending ?? 0,
      rejected: listingByStatus.rejected ?? 0,
      sold: listingByStatus.sold ?? 0,
      totalViews: listingTotals.totalViews,
      byStatus: listingByStatus,
    },
    orders: {
      total: orderTotals.total,
      paidOrders: orderTotals.paidOrders,
      byStatus: orderByStatus,
    },
    revenue: {
      total: Number(orderTotals.totalRevenue.toFixed(2)),
      monthly: monthlyRevenueRows.map((row) => ({
        ...row,
        label: formatMonthLabel(row.year, row.month),
      })),
    },
    reviews: reviewSummary,
  };
}

export async function getBuyerOverviewAnalytics(
  buyerId: string
): Promise<BuyerOverviewAnalytics> {
  const buyerObjectId = new Types.ObjectId(buyerId);

  const [orderFacet, reviewCount] = await Promise.all([
    Order.aggregate<{
      totals: Array<{
        total: number;
        paidOrders: number;
        totalPaid: number;
        totalRefunded: number;
      }>;
      byStatus: Array<{ _id: string | null; count: number }>;
    }>([
      { $match: { buyerId: buyerObjectId } },
      {
        $facet: {
          totals: [
            {
              $group: {
                _id: null,
                total: { $sum: 1 },
                paidOrders: {
                  $sum: {
                    $cond: [{ $eq: ["$paymentStatus", "paid"] }, 1, 0],
                  },
                },
                totalPaid: {
                  $sum: {
                    $cond: [
                      { $eq: ["$paymentStatus", "paid"] },
                      "$amount",
                      0,
                    ],
                  },
                },
                totalRefunded: {
                  $sum: {
                    $cond: [
                      { $eq: ["$paymentStatus", "refunded"] },
                      "$amount",
                      0,
                    ],
                  },
                },
              },
            },
            { $project: { _id: 0 } },
          ],
          byStatus: [
            {
              $group: {
                _id: "$status",
                count: { $sum: 1 },
              },
            },
          ],
        },
      },
    ]),
    Review.countDocuments({ buyerId: buyerObjectId }),
  ]);

  const totals = orderFacet[0]?.totals[0] ?? {
    total: 0,
    paidOrders: 0,
    totalPaid: 0,
    totalRefunded: 0,
  };
  const byStatus = toStatusMap(orderFacet[0]?.byStatus ?? [], ORDER_STATUSES);

  return {
    orders: {
      total: totals.total,
      active:
        (byStatus.pending ?? 0) +
        (byStatus.confirmed ?? 0) +
        (byStatus.shipped ?? 0),
      delivered: byStatus.delivered ?? 0,
      byStatus,
    },
    spending: {
      totalPaid: Number(totals.totalPaid.toFixed(2)),
      paidOrders: totals.paidOrders,
      totalRefunded: Number(totals.totalRefunded.toFixed(2)),
    },
    reviews: {
      total: reviewCount,
    },
  };
}
