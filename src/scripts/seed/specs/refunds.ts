import type { SeedRefundSpec } from "../types.js";

export const REFUND_SPECS: SeedRefundSpec[] = [
  {
    key: "refund_ps5_pending",
    orderKey: "order_confirmed_ps5",
    reason: "changed_mind",
    explanation:
      "I found a similar console bundle locally and no longer need this order. It has not shipped yet, so I am requesting a refund to my original payment method.",
    status: "pending",
    createdDaysAgo: 1,
    reviewedDaysAgo: null,
    adminNote: null,
  },
  {
    key: "refund_dslr_pending",
    orderKey: "order_shipped_canon_dslr",
    reason: "item_not_received",
    explanation:
      "The courier tracking has not updated for three days and the delivery estimate has passed. I would like a refund if the camera cannot be delivered.",
    status: "pending",
    createdDaysAgo: 0,
    reviewedDaysAgo: null,
    adminNote: null,
  },
  {
    key: "refund_apple_watch_rejected",
    orderKey: "order_shipped_apple_watch",
    reason: "other",
    explanation:
      "I would like to cancel the purchase because I changed my mind after the seller had already shipped the watch.",
    status: "rejected",
    createdDaysAgo: 1,
    reviewedDaysAgo: 0,
    adminNote:
      "The parcel is already in transit and the seller dispatched it before the request. Please receive the delivery and request a return only if the item arrives damaged or incorrect.",
  },
  {
    key: "refund_dresser_rejected",
    orderKey: "order_delivered_dresser",
    reason: "not_as_described",
    explanation:
      "The chest of drawers looks darker in person than in the listing photos, so I am requesting a refund.",
    status: "rejected",
    createdDaysAgo: 10,
    reviewedDaysAgo: 8,
    adminNote:
      "The listing described a vintage teak finish with natural patina and the buyer confirmed delivery. The item matches the listing, so the refund request is rejected.",
  },
  {
    key: "refund_canon6d_approved",
    orderKey: "order_refunded_canon_6d",
    reason: "damaged_item",
    explanation:
      "The camera arrived with a cracked rear LCD and the autofocus switch is jammed. I have shared unboxing photos with the seller and admin.",
    status: "approved",
    createdDaysAgo: 9,
    reviewedDaysAgo: 7,
    adminNote:
      "Courier damage confirmed from the unboxing photos; in-app refund approved.",
  },
  {
    key: "refund_ps_classic_approved",
    orderKey: "order_refunded_ps_classic",
    reason: "wrong_item",
    explanation:
      "The console that arrived is the wrong bundle and one controller is missing. I am requesting a refund.",
    status: "approved",
    createdDaysAgo: 8,
    reviewedDaysAgo: 6,
    adminNote:
      "Wrong console bundle confirmed; seller agreed to the in-app refund.",
  },
];

const refundsByKey = new Map<string, SeedRefundSpec>(
  REFUND_SPECS.map((refund) => [refund.key, refund])
);

const refundsByOrderKey = new Map<string, SeedRefundSpec>(
  REFUND_SPECS.map((refund) => [refund.orderKey, refund])
);

export function getRefundSpec(key: string): SeedRefundSpec {
  const spec = refundsByKey.get(key);
  if (!spec) {
    throw new Error(`Missing refund spec for key "${key}"`);
  }
  return spec;
}

export function getRefundSpecByOrderKey(
  orderKey: string
): SeedRefundSpec | undefined {
  return refundsByOrderKey.get(orderKey);
}
