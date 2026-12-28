import {
  formatBDT,
  getListingReviewDaysAgo,
  mustNotBeNull,
} from "../helpers.js";
import type { SeedNotificationSpec } from "../types.js";
import { getListingSpec } from "./listings.js";
import { getOrderSpec } from "./orders.js";
import { getRefundSpec } from "./refunds.js";

export function getOrderAmount(orderKey: string): number {
  return getOrderSpec(orderKey).amount;
}

export function getOrderListingTitle(orderKey: string): string {
  return getListingSpec(getOrderSpec(orderKey).listingKey).title;
}

function listingReviewNotification(args: {
  key: string;
  recipientKey: string;
  listingKey: string;
  approved: boolean;
  isRead: boolean;
}): SeedNotificationSpec {
  const listing = getListingSpec(args.listingKey);
  const title = args.approved ? "Listing approved" : "Listing rejected";
  const message = args.approved
    ? `Your listing "${listing.title}" has been approved and is now live on AbarBazar.`
    : `Your listing "${listing.title}" was rejected: ${listing.rejectionReason ?? "Please review and resubmit."}`;

  return {
    key: args.key,
    recipientKey: args.recipientKey,
    type: "listing_moderation",
    title,
    message,
    relatedKind: "listing",
    relatedKey: listing.key,
    createdDaysAgo: getListingReviewDaysAgo(listing),
    createdHour: 16,
    isRead: args.isRead,
  };
}

function adminRefundNotification(
  refundKey: string,
  isRead: boolean
): SeedNotificationSpec {
  const refund = getRefundSpec(refundKey);
  return {
    key: `notify_admin_${refund.key}`,
    recipientKey: "admin",
    type: "payment",
    title: "New refund request",
    message: `A refund request of ${formatBDT(getOrderAmount(refund.orderKey))} was submitted for "${getOrderListingTitle(refund.orderKey)}".`,
    relatedKind: "refundRequest",
    relatedKey: refund.key,
    createdDaysAgo: refund.createdDaysAgo,
    createdHour: 13,
    isRead,
  };
}

function buyerRefundNotification(args: {
  refundKey: string;
  title: string;
  messageKind: "submitted" | "approved" | "rejected";
  createdHour: number;
  isRead: boolean;
}): SeedNotificationSpec {
  const refund = getRefundSpec(args.refundKey);
  const order = getOrderSpec(refund.orderKey);
  const amount = formatBDT(order.amount);
  const listingTitle = getOrderListingTitle(refund.orderKey);

  let message: string;
  let createdDaysAgo: number;

  if (args.messageKind === "submitted") {
    message = `Your in-app refund request for "${listingTitle}" has been submitted for admin review.`;
    createdDaysAgo = refund.createdDaysAgo;
  } else if (args.messageKind === "approved") {
    message = `Your in-app refund request (${amount}) was approved. Note: ${refund.adminNote ?? "Approved by admin"} (Note: demo/in-app status update only — no real bank/card transfer is processed.)`;
    createdDaysAgo = mustNotBeNull(
      refund.reviewedDaysAgo,
      `${refund.key}.reviewedDaysAgo`
    );
  } else {
    message = `Your refund request (${amount}) was rejected: ${refund.adminNote ?? "No reason provided"}. Your order remains paid.`;
    createdDaysAgo = mustNotBeNull(
      refund.reviewedDaysAgo,
      `${refund.key}.reviewedDaysAgo`
    );
  }

  return {
    key: `notify_buyer_${refund.key}`,
    recipientKey: order.buyerKey,
    type: "payment",
    title: args.title,
    message,
    relatedKind: "refundRequest",
    relatedKey: refund.key,
    createdDaysAgo,
    createdHour: args.createdHour,
    isRead: args.isRead,
  };
}

export const NOTIFICATION_SPECS_PART_1: SeedNotificationSpec[] = [
  // Seller application decisions.
  {
    key: "notify_seller_app_rahim",
    recipientKey: "seller_rahim",
    type: "seller_application",
    title: "Seller application approved",
    message:
      'Congratulations! Your seller application for "Dhaka Gadget Hub" has been approved.',
    relatedKind: "sellerApplication",
    relatedKey: "seller_rahim:approved",
    createdDaysAgo: 45,
    createdHour: 11,
    isRead: true,
  },
  {
    key: "notify_seller_app_farhana",
    recipientKey: "seller_farhana",
    type: "seller_application",
    title: "Seller application approved",
    message:
      'Congratulations! Your seller application for "Chattogram Home & Craft" has been approved.',
    relatedKind: "sellerApplication",
    relatedKey: "seller_farhana:approved",
    createdDaysAgo: 40,
    createdHour: 11,
    isRead: true,
  },
  {
    key: "notify_seller_app_nabila",
    recipientKey: "seller_nabila",
    type: "seller_application",
    title: "Seller application approved",
    message:
      'Congratulations! Your seller application for "Gulshan Tech & Lifestyle" has been approved.',
    relatedKind: "sellerApplication",
    relatedKey: "seller_nabila:approved",
    createdDaysAgo: 24,
    createdHour: 11,
    isRead: true,
  },
  {
    key: "notify_seller_app_sajid",
    recipientKey: "seller_sajid",
    type: "seller_application",
    title: "Seller application approved",
    message:
      'Congratulations! Your seller application for "Chattogram Sports & Cycle House" has been approved.',
    relatedKind: "sellerApplication",
    relatedKey: "seller_sajid:approved",
    createdDaysAgo: 29,
    createdHour: 11,
    isRead: true,
  },
  // Listing moderation decisions.
  listingReviewNotification({
    key: "notify_listing_smart_tv_approved",
    recipientKey: "seller_rahim",
    listingKey: "smart_tv",
    approved: true,
    isRead: true,
  }),
  listingReviewNotification({
    key: "notify_listing_oneplus8_approved",
    recipientKey: "seller_nabila",
    listingKey: "oneplus8",
    approved: true,
    isRead: false,
  }),
  listingReviewNotification({
    key: "notify_listing_elitebook_approved",
    recipientKey: "seller_nabila",
    listingKey: "elitebook",
    approved: true,
    isRead: true,
  }),
  listingReviewNotification({
    key: "notify_listing_badminton_approved",
    recipientKey: "seller_sajid",
    listingKey: "badminton_set",
    approved: true,
    isRead: false,
  }),
  listingReviewNotification({
    key: "notify_listing_exercise_bike_rejected",
    recipientKey: "seller_sajid",
    listingKey: "rejected_exercise_bike",
    approved: false,
    isRead: true,
  }),
  listingReviewNotification({
    key: "notify_listing_racket_rejected",
    recipientKey: "seller_sajid",
    listingKey: "rejected_racket",
    approved: false,
    isRead: true,
  }),
  // Refund request notifications to admin and buyers.
  adminRefundNotification("refund_ps5_pending", false),
  adminRefundNotification("refund_dslr_pending", false),
  adminRefundNotification("refund_apple_watch_rejected", true),
  adminRefundNotification("refund_dresser_rejected", true),
  adminRefundNotification("refund_canon6d_approved", true),
  adminRefundNotification("refund_ps_classic_approved", true),
  buyerRefundNotification({
    refundKey: "refund_ps5_pending",
    title: "Refund request submitted",
    messageKind: "submitted",
    createdHour: 13,
    isRead: false,
  }),
  buyerRefundNotification({
    refundKey: "refund_dslr_pending",
    title: "Refund request submitted",
    messageKind: "submitted",
    createdHour: 12,
    isRead: false,
  }),
  buyerRefundNotification({
    refundKey: "refund_apple_watch_rejected",
    title: "Refund request rejected",
    messageKind: "rejected",
    createdHour: 15,
    isRead: false,
  }),
  buyerRefundNotification({
    refundKey: "refund_dresser_rejected",
    title: "Refund request rejected",
    messageKind: "rejected",
    createdHour: 15,
    isRead: true,
  }),
  buyerRefundNotification({
    refundKey: "refund_canon6d_approved",
    title: "Refund request approved",
    messageKind: "approved",
    createdHour: 15,
    isRead: true,
  }),
  buyerRefundNotification({
    refundKey: "refund_ps_classic_approved",
    title: "Refund request approved",
    messageKind: "approved",
    createdHour: 15,
    isRead: true,
  }),
];
