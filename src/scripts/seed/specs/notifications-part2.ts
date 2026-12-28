import { mustNotBeNull } from "../helpers.js";
import type { SeedNotificationSpec } from "../types.js";
import {
  getOrderAmount,
  getOrderListingTitle,
} from "./notifications-part1.js";
import { getOrderSpec } from "./orders.js";
import { getPaymentSpecByOrderKey } from "./payments.js";

type OrderLifecycleEvent = "created" | "shipped" | "delivered" | "cancelled";

function eventDaysAgo(orderKey: string, event: OrderLifecycleEvent): number {
  const order = getOrderSpec(orderKey);
  if (event === "created") {
    return order.createdDaysAgo;
  }
  if (event === "shipped") {
    return mustNotBeNull(order.shippedDaysAgo, `${orderKey}.shippedDaysAgo`);
  }
  if (event === "delivered") {
    return mustNotBeNull(
      order.deliveredDaysAgo,
      `${orderKey}.deliveredDaysAgo`
    );
  }
  return mustNotBeNull(
    order.cancelledDaysAgo,
    `${orderKey}.cancelledDaysAgo`
  );
}

function orderLifecycleNotification(args: {
  key: string;
  recipientKey: string;
  type: "order" | "payment";
  title: string;
  message: string;
  orderKey: string;
  event: OrderLifecycleEvent;
  createdHour: number;
  isRead: boolean;
}): SeedNotificationSpec {
  return {
    key: args.key,
    recipientKey: args.recipientKey,
    type: args.type,
    title: args.title,
    message: args.message,
    relatedKind: "order",
    relatedKey: args.orderKey,
    createdDaysAgo: eventDaysAgo(args.orderKey, args.event),
    createdHour: args.createdHour,
    isRead: args.isRead,
  };
}

const g21Title = getOrderListingTitle("order_pending_galaxy_s21");
const tabTitle = getOrderListingTitle("order_pending_galaxy_tab");
const tabTxn = getPaymentSpecByOrderKey("order_pending_galaxy_tab").transactionId;
const ps5Title = getOrderListingTitle("order_confirmed_ps5");
const ps5Amount = getOrderAmount("order_confirmed_ps5");
const dslrTitle = getOrderListingTitle("order_shipped_canon_dslr");
const watchTitle = getOrderListingTitle("order_shipped_apple_watch");
const dresserTitle = getOrderListingTitle("order_delivered_dresser");
const ebikeTitle = getOrderListingTitle("order_delivered_cargo_ebike");
const ebikeAmount = getOrderAmount("order_delivered_cargo_ebike");
const bookshelfTitle = getOrderListingTitle("order_delivered_bookshelf");
const textbooksTitle = getOrderListingTitle("order_delivered_textbooks");
const headphonesTitle = getOrderListingTitle("order_cancelled_headphones");
const headphonesTxn = getPaymentSpecByOrderKey(
  "order_cancelled_headphones"
).transactionId;

export const NOTIFICATION_SPECS_PART_2: SeedNotificationSpec[] = [
  orderLifecycleNotification({
    key: "notify_order_g21_created",
    recipientKey: "seller_nabila",
    type: "order",
    title: "New order received",
    message: `A buyer placed an order for "${g21Title}".`,
    orderKey: "order_pending_galaxy_s21",
    event: "created",
    createdHour: 11,
    isRead: false,
  }),
  orderLifecycleNotification({
    key: "notify_order_tab_created",
    recipientKey: "seller_nabila",
    type: "order",
    title: "New order received",
    message: `A buyer placed an order for "${tabTitle}".`,
    orderKey: "order_pending_galaxy_tab",
    event: "created",
    createdHour: 11,
    isRead: true,
  }),
  orderLifecycleNotification({
    key: "notify_payment_tab_failed",
    recipientKey: "buyer_mehedi",
    type: "payment",
    title: "Payment failed",
    message: `Your payment attempt (${tabTxn}) could not be completed.`,
    orderKey: "order_pending_galaxy_tab",
    event: "created",
    createdHour: 12,
    isRead: true,
  }),
  orderLifecycleNotification({
    key: "notify_payment_ps5_success",
    recipientKey: "buyer_nusrat",
    type: "payment",
    title: "Payment successful",
    message: `Your payment of ${ps5Amount} BDT for "${ps5Title}" was verified and your order is confirmed.`,
    orderKey: "order_confirmed_ps5",
    event: "created",
    createdHour: 12,
    isRead: true,
  }),
  orderLifecycleNotification({
    key: "notify_order_ps5_paid_confirmed",
    recipientKey: "seller_rahim",
    type: "order",
    title: "Order paid and confirmed",
    message: `Payment received for "${ps5Title}". The order is ready to ship.`,
    orderKey: "order_confirmed_ps5",
    event: "created",
    createdHour: 12,
    isRead: true,
  }),
  orderLifecycleNotification({
    key: "notify_order_dslr_created",
    recipientKey: "seller_rahim",
    type: "order",
    title: "New order received",
    message: `A buyer placed an order for "${dslrTitle}".`,
    orderKey: "order_shipped_canon_dslr",
    event: "created",
    createdHour: 10,
    isRead: true,
  }),
  orderLifecycleNotification({
    key: "notify_order_dslr_shipped",
    recipientKey: "buyer_arif",
    type: "order",
    title: "Order shipped",
    message: `Your order for "${dslrTitle}" has been shipped.`,
    orderKey: "order_shipped_canon_dslr",
    event: "shipped",
    createdHour: 16,
    isRead: false,
  }),
  orderLifecycleNotification({
    key: "notify_order_watch_shipped",
    recipientKey: "buyer_samira",
    type: "order",
    title: "Order shipped",
    message: `Your order for "${watchTitle}" has been shipped.`,
    orderKey: "order_shipped_apple_watch",
    event: "shipped",
    createdHour: 16,
    isRead: true,
  }),
  orderLifecycleNotification({
    key: "notify_order_watch_paid_confirmed",
    recipientKey: "seller_nabila",
    type: "order",
    title: "Order paid and confirmed",
    message: `Payment received for "${watchTitle}". The order is ready to ship.`,
    orderKey: "order_shipped_apple_watch",
    event: "created",
    createdHour: 12,
    isRead: true,
  }),
  orderLifecycleNotification({
    key: "notify_order_dresser_delivered",
    recipientKey: "seller_farhana",
    type: "order",
    title: "Order delivered",
    message: `The buyer confirmed delivery for "${dresserTitle}".`,
    orderKey: "order_delivered_dresser",
    event: "delivered",
    createdHour: 18,
    isRead: true,
  }),
  orderLifecycleNotification({
    key: "notify_payment_ebike_success",
    recipientKey: "buyer_tasnim",
    type: "payment",
    title: "Payment successful",
    message: `Your payment of ${ebikeAmount} BDT for "${ebikeTitle}" was verified and your order is confirmed.`,
    orderKey: "order_delivered_cargo_ebike",
    event: "created",
    createdHour: 12,
    isRead: true,
  }),
  orderLifecycleNotification({
    key: "notify_order_ebike_delivered",
    recipientKey: "seller_sajid",
    type: "order",
    title: "Order delivered",
    message: `The buyer confirmed delivery for "${ebikeTitle}".`,
    orderKey: "order_delivered_cargo_ebike",
    event: "delivered",
    createdHour: 18,
    isRead: true,
  }),
  orderLifecycleNotification({
    key: "notify_order_bookshelf_shipped",
    recipientKey: "buyer_mehedi",
    type: "order",
    title: "Order shipped",
    message: `Your order for "${bookshelfTitle}" has been shipped.`,
    orderKey: "order_delivered_bookshelf",
    event: "shipped",
    createdHour: 16,
    isRead: true,
  }),
  orderLifecycleNotification({
    key: "notify_order_textbooks_delivered",
    recipientKey: "seller_farhana",
    type: "order",
    title: "Order delivered",
    message: `The buyer confirmed delivery for "${textbooksTitle}".`,
    orderKey: "order_delivered_textbooks",
    event: "delivered",
    createdHour: 18,
    isRead: true,
  }),
  orderLifecycleNotification({
    key: "notify_payment_headphones_cancelled",
    recipientKey: "buyer_nusrat",
    type: "payment",
    title: "Payment cancelled",
    message: `Your payment attempt (${headphonesTxn}) was cancelled.`,
    orderKey: "order_cancelled_headphones",
    event: "created",
    createdHour: 17,
    isRead: false,
  }),
  orderLifecycleNotification({
    key: "notify_order_headphones_cancelled",
    recipientKey: "seller_rahim",
    type: "order",
    title: "Order cancelled",
    message: `The order for "${headphonesTitle}" has been cancelled.`,
    orderKey: "order_cancelled_headphones",
    event: "cancelled",
    createdHour: 10,
    isRead: false,
  }),
];
