import { ObjectId, type Document } from "mongodb";
import { Types } from "mongoose";
import { getDb } from "../../config/db.js";
import { USER_COLLECTION } from "../../constants/user.js";
import type { AuthenticatedUser } from "../../types/express.js";
import { AppError } from "../../utils/AppError.js";
import {
  Listing,
  PUBLIC_AVAILABLE_STATUSES,
} from "../listings/listing.model.js";
import { createNotificationSafe } from "../notifications/notification.service.js";
import { Payment } from "../payments/payment.model.js";
import { Order, type IOrder } from "./order.model.js";
import type {
  CreateOrderInput,
  ListOrdersQuery,
  OrderDTO,
  OrderPartySummary,
  OrderWithPartiesDTO,
  PaginatedOrdersResult,
} from "./order.types.js";

function toOrderDTO(doc: IOrder & { _id: Types.ObjectId }): OrderDTO {
  return {
    id: doc._id.toString(),
    buyerId: doc.buyerId.toString(),
    sellerId: doc.sellerId.toString(),
    listingId: doc.listingId.toString(),
    listingSnapshot: {
      title: doc.listingSnapshot.title,
      price: doc.listingSnapshot.price,
      imageUrl: doc.listingSnapshot.imageUrl ?? null,
    },
    amount: doc.amount,
    status: doc.status,
    paymentStatus: doc.paymentStatus,
    shippingAddress: {
      fullName: doc.shippingAddress.fullName,
      phone: doc.shippingAddress.phone,
      addressLine: doc.shippingAddress.addressLine,
      city: doc.shippingAddress.city,
      postalCode: doc.shippingAddress.postalCode ?? null,
      notes: doc.shippingAddress.notes ?? null,
    },
    shippedAt: doc.shippedAt ?? null,
    deliveredAt: doc.deliveredAt ?? null,
    cancelledAt: doc.cancelledAt ?? null,
    cancelledBy: doc.cancelledBy ? doc.cancelledBy.toString() : null,
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
  };
}

function toPartySummary(doc: Document): OrderPartySummary {
  return {
    id: String(doc._id),
    name: typeof doc.name === "string" ? doc.name : "",
    ...(typeof doc.businessName === "string"
      ? { businessName: doc.businessName }
      : {}),
  };
}

function isDuplicateKeyError(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code?: unknown }).code === 11000
  );
}

async function attachParties(
  docs: Array<IOrder & { _id: Types.ObjectId }>
): Promise<OrderWithPartiesDTO[]> {
  if (docs.length === 0) {
    return [];
  }

  const userIds = [
    ...new Set(
      docs.flatMap((doc) => [doc.buyerId.toString(), doc.sellerId.toString()])
    ),
  ].map((id) => new ObjectId(id));

  const orderIds = docs.map((doc) => doc._id);
  const [userDocs, paymentDocs] = await Promise.all([
    getDb()
      .collection(USER_COLLECTION)
      .find(
        { _id: { $in: userIds } },
        { projection: { name: 1, businessName: 1 } }
      )
      .toArray(),
    Payment.find(
      { orderId: { $in: orderIds } },
      { orderId: 1, method: 1, createdAt: 1 }
    )
      .sort({ createdAt: -1 })
      .lean(),
  ]);

  const userMap = new Map<string, OrderPartySummary>(
    userDocs.map((doc) => [String(doc._id), toPartySummary(doc)])
  );

  const paymentMethodMap = new Map<string, string>();
  for (const payment of paymentDocs) {
    const key = payment.orderId.toString();
    if (!paymentMethodMap.has(key)) {
      paymentMethodMap.set(key, payment.method);
    }
  }

  return docs.map((doc) => ({
    ...toOrderDTO(doc),
    buyer: userMap.get(doc.buyerId.toString()) ?? null,
    seller: userMap.get(doc.sellerId.toString()) ?? null,
    paymentMethod: paymentMethodMap.get(doc._id.toString()) ?? null,
  }));
}

export async function createOrder(
  buyer: AuthenticatedUser,
  input: CreateOrderInput
): Promise<OrderDTO> {
  if (buyer.role === "admin") {
    throw new AppError(
      403,
      "Administrators cannot purchase listings or initiate checkout"
    );
  }

  const isEligibleBuyer =
    buyer.role === "user" ||
    (buyer.role === "seller" && buyer.sellerStatus === "approved");

  if (!isEligibleBuyer) {
    throw new AppError(
      403,
      "Only buyers and approved sellers can purchase listings"
    );
  }

  if (!Types.ObjectId.isValid(input.listingId)) {
    throw new AppError(400, "Invalid listing ID");
  }

  const listingObjectId = new Types.ObjectId(input.listingId);
  const buyerObjectId = new Types.ObjectId(buyer.id);

  // Atomically reserve the listing so concurrent buyers cannot both purchase it.
  const reservedListing = await Listing.findOneAndUpdate(
    {
      _id: listingObjectId,
      status: { $in: PUBLIC_AVAILABLE_STATUSES },
      sellerId: { $ne: buyerObjectId },
    },
    {
      $set: {
        status: "sold",
        isFeatured: false,
      },
    },
    { returnDocument: "before" }
  ).lean();

  if (!reservedListing) {
    const existingListing = await Listing.findById(listingObjectId)
      .select({ status: 1, sellerId: 1 })
      .lean();

    if (!existingListing) {
      throw new AppError(404, "Listing not found");
    }

    if (existingListing.sellerId.toString() === buyer.id) {
      throw new AppError(400, "You cannot purchase your own listing");
    }

    if (existingListing.status === "sold") {
      throw new AppError(409, "This listing has already been sold");
    }

    throw new AppError(
      409,
      "This listing is not currently available for purchase"
    );
  }

  try {
    const created = await Order.create({
      buyerId: buyerObjectId,
      sellerId: reservedListing.sellerId,
      listingId: reservedListing._id,
      listingSnapshot: {
        title: reservedListing.title,
        price: reservedListing.price,
        imageUrl: reservedListing.images[0]?.url ?? null,
      },
      amount: reservedListing.price,
      status: "pending",
      paymentStatus: "unpaid",
      shippingAddress: {
        fullName: input.shippingAddress.fullName,
        phone: input.shippingAddress.phone,
        addressLine: input.shippingAddress.addressLine,
        city: input.shippingAddress.city,
        postalCode: input.shippingAddress.postalCode ?? null,
        notes: input.shippingAddress.notes ?? null,
      },
      shippedAt: null,
      deliveredAt: null,
      cancelledAt: null,
      cancelledBy: null,
    });

    await createNotificationSafe({
      userId: created.sellerId.toString(),
      type: "order",
      title: "New order received",
      message: `A buyer placed an order for "${reservedListing.title}".`,
      relatedId: created._id.toString(),
      relatedType: "order",
    });

    return toOrderDTO(created);
  } catch (error) {
    // Roll back the listing reservation if order creation fails.
    await Listing.updateOne(
      { _id: listingObjectId, status: "sold" },
      { $set: { status: reservedListing.status } }
    );

    if (isDuplicateKeyError(error)) {
      throw new AppError(
        409,
        "An active order already exists for this listing"
      );
    }

    throw error;
  }
}

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function getOrderSort(sort: ListOrdersQuery["sort"]): Record<string, 1 | -1> {
  switch (sort) {
    case "oldest":
      return { createdAt: 1 };
    case "amount_asc":
      return { amount: 1, createdAt: -1 };
    case "amount_desc":
      return { amount: -1, createdAt: -1 };
    case "newest":
    default:
      return { createdAt: -1 };
  }
}

async function listOrdersWithFilter(
  filter: Record<string, unknown>,
  query: ListOrdersQuery
): Promise<PaginatedOrdersResult> {
  if (query.status) {
    filter.status = query.status;
  }

  if (query.paymentStatus) {
    filter.paymentStatus = query.paymentStatus;
  }

  const trimmedSearch = query.search?.trim();
  if (trimmedSearch) {
    const regex = new RegExp(escapeRegex(trimmedSearch), "i");
    const orConditions: Array<Record<string, unknown>> = [
      { "listingSnapshot.title": regex },
      { "shippingAddress.fullName": regex },
    ];
    if (Types.ObjectId.isValid(trimmedSearch)) {
      orConditions.push({ _id: new Types.ObjectId(trimmedSearch) });
    }
    filter.$or = orConditions;
  }

  const skip = (query.page - 1) * query.limit;

  const [docs, total] = await Promise.all([
    Order.find(filter)
      .sort(getOrderSort(query.sort))
      .skip(skip)
      .limit(query.limit)
      .lean(),
    Order.countDocuments(filter),
  ]);

  const orders = await attachParties(docs);

  return {
    orders,
    meta: {
      page: query.page,
      limit: query.limit,
      total,
      totalPages: total === 0 ? 0 : Math.ceil(total / query.limit),
    },
  };
}

export async function listBuyerOrders(
  buyerId: string,
  query: ListOrdersQuery
): Promise<PaginatedOrdersResult> {
  return listOrdersWithFilter(
    { buyerId: new Types.ObjectId(buyerId) },
    query
  );
}

export async function listSellerOrders(
  sellerId: string,
  query: ListOrdersQuery
): Promise<PaginatedOrdersResult> {
  return listOrdersWithFilter(
    { sellerId: new Types.ObjectId(sellerId) },
    query
  );
}

export async function listAdminOrders(
  query: ListOrdersQuery
): Promise<PaginatedOrdersResult> {
  return listOrdersWithFilter({}, query);
}

export async function getAuthorizedOrderById(
  orderId: string,
  requester: AuthenticatedUser
): Promise<OrderWithPartiesDTO> {
  if (!Types.ObjectId.isValid(orderId)) {
    throw new AppError(400, "Invalid order ID");
  }

  const order = await Order.findById(new Types.ObjectId(orderId)).lean();
  if (!order) {
    throw new AppError(404, "Order not found");
  }

  const isBuyer = order.buyerId.toString() === requester.id;
  const isSeller = order.sellerId.toString() === requester.id;
  const isAdmin = requester.role === "admin";

  if (!isBuyer && !isSeller && !isAdmin) {
    throw new AppError(403, "You do not have permission to view this order");
  }

  const [withParties] = await attachParties([order]);
  return withParties!;
}

export async function shipOrder(
  orderId: string,
  sellerId: string
): Promise<OrderDTO> {
  if (!Types.ObjectId.isValid(orderId)) {
    throw new AppError(400, "Invalid order ID");
  }

  const orderObjectId = new Types.ObjectId(orderId);
  const existing = await Order.findById(orderObjectId).lean();

  if (!existing) {
    throw new AppError(404, "Order not found");
  }

  if (existing.sellerId.toString() !== sellerId) {
    throw new AppError(403, "You can only ship orders for your own listings");
  }

  if (existing.status !== "confirmed" || existing.paymentStatus !== "paid") {
    throw new AppError(
      409,
      "Only confirmed and paid orders can be marked as shipped"
    );
  }

  const updated = await Order.findOneAndUpdate(
    {
      _id: orderObjectId,
      sellerId: new Types.ObjectId(sellerId),
      status: "confirmed",
      paymentStatus: "paid",
    },
    {
      $set: {
        status: "shipped",
        shippedAt: new Date(),
      },
    },
    { returnDocument: "after" }
  ).lean();

  if (!updated) {
    throw new AppError(409, "Order status could not be updated to shipped");
  }

  await createNotificationSafe({
    userId: updated.buyerId.toString(),
    type: "order",
    title: "Order shipped",
    message: `Your order for "${updated.listingSnapshot.title}" has been shipped.`,
    relatedId: updated._id.toString(),
    relatedType: "order",
  });

  return toOrderDTO(updated);
}

export async function confirmOrderDelivery(
  orderId: string,
  buyerId: string
): Promise<OrderDTO> {
  if (!Types.ObjectId.isValid(orderId)) {
    throw new AppError(400, "Invalid order ID");
  }

  const orderObjectId = new Types.ObjectId(orderId);
  const existing = await Order.findById(orderObjectId).lean();

  if (!existing) {
    throw new AppError(404, "Order not found");
  }

  if (existing.buyerId.toString() !== buyerId) {
    throw new AppError(403, "Only the buyer can confirm delivery for this order");
  }

  if (existing.status !== "shipped") {
    throw new AppError(
      409,
      "Only shipped orders can be confirmed as delivered"
    );
  }

  const updated = await Order.findOneAndUpdate(
    {
      _id: orderObjectId,
      buyerId: new Types.ObjectId(buyerId),
      status: "shipped",
    },
    {
      $set: {
        status: "delivered",
        deliveredAt: new Date(),
      },
    },
    { returnDocument: "after" }
  ).lean();

  if (!updated) {
    throw new AppError(409, "Order delivery could not be confirmed");
  }

  await createNotificationSafe({
    userId: updated.sellerId.toString(),
    type: "order",
    title: "Order delivered",
    message: `The buyer confirmed delivery for "${updated.listingSnapshot.title}".`,
    relatedId: updated._id.toString(),
    relatedType: "order",
  });

  return toOrderDTO(updated);
}

export async function cancelOrder(
  orderId: string,
  requester: AuthenticatedUser
): Promise<OrderDTO> {
  if (!Types.ObjectId.isValid(orderId)) {
    throw new AppError(400, "Invalid order ID");
  }

  const orderObjectId = new Types.ObjectId(orderId);
  const existing = await Order.findById(orderObjectId).lean();

  if (!existing) {
    throw new AppError(404, "Order not found");
  }

  const isBuyer = existing.buyerId.toString() === requester.id;
  const isAdmin = requester.role === "admin";

  if (!isBuyer && !isAdmin) {
    throw new AppError(403, "You do not have permission to cancel this order");
  }

  if (existing.status !== "pending") {
    throw new AppError(
      409,
      `Only pending orders can be cancelled (current status: ${existing.status})`
    );
  }

  if (existing.paymentStatus === "paid") {
    throw new AppError(
      409,
      "Paid orders cannot be cancelled directly; a refund workflow is required"
    );
  }

  const updated = await Order.findOneAndUpdate(
    {
      _id: orderObjectId,
      status: "pending",
      paymentStatus: { $ne: "paid" },
    },
    {
      $set: {
        status: "cancelled",
        cancelledAt: new Date(),
        cancelledBy: new Types.ObjectId(requester.id),
      },
    },
    { returnDocument: "after" }
  ).lean();

  if (!updated) {
    throw new AppError(409, "Order could not be cancelled");
  }

  // Restore listing availability so other buyers can purchase it again.
  await Listing.updateOne(
    { _id: existing.listingId, status: "sold" },
    { $set: { status: "approved" } }
  );

  const notifyUserId =
    requester.id === updated.buyerId.toString()
      ? updated.sellerId.toString()
      : updated.buyerId.toString();

  await createNotificationSafe({
    userId: notifyUserId,
    type: "order",
    title: "Order cancelled",
    message: `The order for "${updated.listingSnapshot.title}" has been cancelled.`,
    relatedId: updated._id.toString(),
    relatedType: "order",
  });

  return toOrderDTO(updated);
}
