import { ObjectId } from "mongodb";
import { Types } from "mongoose";
import { disconnectDatabase, getDb } from "../config/db.js";
import { env } from "../config/env.js";
import { USER_COLLECTION } from "../constants/user.js";
import { initAuth } from "../lib/auth.js";
import { Category } from "../modules/categories/category.model.js";
import {
  Listing,
  type ListingCondition,
  type ListingStatus,
} from "../modules/listings/listing.model.js";
import { Order } from "../modules/orders/order.model.js";
import { Payment } from "../modules/payments/payment.model.js";
import { Review } from "../modules/reviews/review.model.js";
import { SellerApplication } from "../modules/sellers/sellerApplication.model.js";
import { WishlistItem } from "../modules/wishlist/wishlist.model.js";

interface SeedUserSpec {
  key: string;
  name: string;
  email: string;
  phone: string;
  address: string;
  role: "admin" | "user" | "seller";
  sellerStatus?: "pending" | "approved" | "rejected";
  businessName?: string;
  businessDescription?: string;
}

interface SeedCategorySpec {
  name: string;
  slug: string;
  description: string;
  image: string;
}

interface SeedListingSpec {
  key: string;
  title: string;
  description: string;
  imageUrl: string;
  price: number;
  categorySlug: string;
  condition: ListingCondition;
  location: string;
  sellerKey: string;
  status: ListingStatus;
  isFeatured?: boolean;
  views: number;
  rejectionReason?: string;
}

const INITIAL_USERS: SeedUserSpec[] = [
  {
    key: "admin",
    name: "Mahmudul Hasan",
    email: "admin@abarbazar.com",
    phone: "01711-000101",
    address: "House 14, Road 7, Dhanmondi, Dhaka",
    role: "admin",
  },
  {
    key: "seller_rahim",
    name: "Rahim Uddin",
    email: "rahim.uddin@abarbazar.com",
    phone: "01711-000201",
    address: "Mirpur 10, Dhaka",
    role: "seller",
    sellerStatus: "approved",
    businessName: "Dhaka Gadget Hub",
    businessDescription:
      "Verified pre-owned laptops, smartphones, and electronics in Mirpur, Dhaka.",
  },
  {
    key: "seller_farhana",
    name: "Farhana Akter",
    email: "farhana.akter@abarbazar.com",
    phone: "01812-000202",
    address: "Agrabad, Chattogram",
    role: "seller",
    sellerStatus: "approved",
    businessName: "Chattogram Home & Craft",
    businessDescription:
      "Quality second-hand furniture, books, and home essentials from Chattogram.",
  },
  {
    key: "seller_pending",
    name: "Tanvir Ahmed",
    email: "tanvir.ahmed@abarbazar.com",
    phone: "01913-000203",
    address: "Zindabazar, Sylhet",
    role: "user",
    sellerStatus: "pending",
  },
  {
    key: "buyer_nusrat",
    name: "Nusrat Jahan",
    email: "nusrat.jahan@abarbazar.com",
    phone: "01614-000301",
    address: "Banani Road 11, Dhaka",
    role: "user",
  },
  {
    key: "buyer_arif",
    name: "Arifur Rahman",
    email: "arifur.rahman@abarbazar.com",
    phone: "01515-000302",
    address: "Shaheb Bazar, Rajshahi",
    role: "user",
  },
];

const INITIAL_CATEGORIES: SeedCategorySpec[] = [
  {
    name: "Electronics",
    slug: "electronics",
    description: "Pre-owned laptops, phones, audio gear, and accessories.",
    image:
      "https://images.unsplash.com/photo-1519389950473-47ba0277781c?auto=format&fit=crop&w=800&q=80",
  },
  {
    name: "Furniture",
    slug: "furniture",
    description: "Tables, chairs, shelves, and home office essentials.",
    image:
      "https://images.unsplash.com/photo-1555041469-a586c61ea9bc?auto=format&fit=crop&w=800&q=80",
  },
  {
    name: "Books & Stationery",
    slug: "books-stationery",
    description: "Academic books, novels, study guides, and desk supplies.",
    image:
      "https://images.unsplash.com/photo-1512820790803-83ca734da794?auto=format&fit=crop&w=800&q=80",
  },
  {
    name: "Bicycles & Mobility",
    slug: "bicycles-mobility",
    description: "Commuter cycles, helmets, and everyday transport gear.",
    image:
      "https://images.unsplash.com/photo-1485965120184-e220f721d03e?auto=format&fit=crop&w=800&q=80",
  },
  {
    name: "Fashion & Accessories",
    slug: "fashion-accessories",
    description: "Watches, backpacks, jackets, and gently used apparel.",
    image:
      "https://images.unsplash.com/photo-1523275335684-37898b6baf30?auto=format&fit=crop&w=800&q=80",
  },
  {
    name: "Cameras & Photography",
    slug: "cameras-photography",
    description: "DSLR bodies, mirrorless cameras, lenses, and tripods.",
    image:
      "https://images.unsplash.com/photo-1516035069371-29a1b244cc32?auto=format&fit=crop&w=800&q=80",
  },
];

const INITIAL_LISTINGS: SeedListingSpec[] = [
  {
    key: "thinkpad",
    title: "Lenovo ThinkPad T480 (Core i5, 16GB RAM, 512GB SSD)",
    description:
      "Well-maintained business laptop used gently for remote software work in Dhaka. Battery holds 4–5 hours comfortably. Includes original 65W Type-C charger.",
    imageUrl:
      "https://images.unsplash.com/photo-1496181133206-80ce9b88a853?auto=format&fit=crop&w=900&q=80",
    price: 34500,
    categorySlug: "electronics",
    condition: "like-new",
    location: "Mirpur, Dhaka",
    sellerKey: "seller_rahim",
    status: "approved",
    isFeatured: true,
    views: 142,
  },
  {
    key: "iphone13",
    title: "iPhone 13 128GB Midnight (Factory Unlocked)",
    description:
      "Clean condition iPhone 13 with 88% battery health. No scratches on the screen, used with tempered glass and cover since day one. Box included.",
    imageUrl:
      "https://images.unsplash.com/photo-1632661674596-df8be070a5c5?auto=format&fit=crop&w=900&q=80",
    price: 56000,
    categorySlug: "electronics",
    condition: "like-new",
    location: "Dhanmondi, Dhaka",
    sellerKey: "seller_rahim",
    status: "approved",
    isFeatured: true,
    views: 215,
  },
  {
    key: "headphones",
    title: "Sony WH-1000XM4 Noise Cancelling Headphones",
    description:
      "Awesome sound quality and ANC for commuting or office focus. Ear pads are clean and carry case with audio cable is included.",
    imageUrl:
      "https://images.unsplash.com/photo-1505740420928-5e560c06d30e?auto=format&fit=crop&w=900&q=80",
    price: 18500,
    categorySlug: "electronics",
    condition: "used",
    location: "Uttara, Dhaka",
    sellerKey: "seller_rahim",
    status: "approved",
    isFeatured: false,
    views: 89,
  },
  {
    key: "desk",
    title: "Solid Teak Wood Study Desk with Two Drawers",
    description:
      "Sturdy handmade teak wood desk suitable for home office or student setup. Minor natural wear on the left corner, very solid frame.",
    imageUrl:
      "https://images.unsplash.com/photo-1518455027359-f3f8164ba6bd?auto=format&fit=crop&w=900&q=80",
    price: 9200,
    categorySlug: "furniture",
    condition: "used",
    location: "Agrabad, Chattogram",
    sellerKey: "seller_farhana",
    status: "approved",
    isFeatured: true,
    views: 74,
  },
  {
    key: "chair",
    title: "Ergonomic Mesh Office Chair (Adjustable Lumbar)",
    description:
      "Comfortable breathable mesh back office chair with smooth casters and height adjustment. Selling because I relocated to a furnished apartment.",
    imageUrl:
      "https://images.unsplash.com/photo-1580480055273-228ff5388ef8?auto=format&fit=crop&w=900&q=80",
    price: 6800,
    categorySlug: "furniture",
    condition: "like-new",
    location: "Nasirabad, Chattogram",
    sellerKey: "seller_farhana",
    status: "approved",
    isFeatured: false,
    views: 63,
  },
  {
    key: "books_bundle",
    title: "Computer Science Fundamentals Book Bundle (5 Books)",
    description:
      "Includes Clean Code, Grokking Algorithms, and three undergraduate CS textbooks. Minimal pencil highlights, crisp pages.",
    imageUrl:
      "https://images.unsplash.com/photo-1495446815901-a7297e633e8d?auto=format&fit=crop&w=900&q=80",
    price: 2200,
    categorySlug: "books-stationery",
    condition: "used",
    location: "Chawkbazar, Chattogram",
    sellerKey: "seller_farhana",
    status: "approved",
    isFeatured: false,
    views: 51,
  },
  {
    key: "bicycle",
    title: "Phoenix 26-inch Commuter Mountain Bicycle",
    description:
      "Great daily ride for university campus or city roads. Gears shift smoothly and tires were replaced two months ago. Free lock included.",
    imageUrl:
      "https://images.unsplash.com/photo-1532298229144-0ec0c57515c7?auto=format&fit=crop&w=900&q=80",
    price: 8900,
    categorySlug: "bicycles-mobility",
    condition: "used",
    location: "Khulshi, Chattogram",
    sellerKey: "seller_farhana",
    status: "approved",
    isFeatured: true,
    views: 118,
  },
  {
    key: "watch",
    title: "Casio Edifice Chronograph Watch (Stainless Steel)",
    description:
      "Original Casio Edifice with silver stainless steel strap and fresh battery. Kept safely in box for special occasions.",
    imageUrl:
      "https://images.unsplash.com/photo-1524805444758-089113d48a6d?auto=format&fit=crop&w=900&q=80",
    price: 7500,
    categorySlug: "fashion-accessories",
    condition: "like-new",
    location: "Banani, Dhaka",
    sellerKey: "seller_rahim",
    status: "approved",
    isFeatured: false,
    views: 97,
  },
  {
    key: "pending_monitor",
    title: "Dell 24-inch IPS Full HD Monitor (75Hz)",
    description:
      "Crisp 1080p IPS display with HDMI and DisplayPort cables included. No dead pixels. Pending moderator review before going live.",
    imageUrl:
      "https://images.unsplash.com/photo-1527443224154-c4a3942d3acf?auto=format&fit=crop&w=900&q=80",
    price: 11500,
    categorySlug: "electronics",
    condition: "used",
    location: "Mirpur, Dhaka",
    sellerKey: "seller_rahim",
    status: "pending",
    isFeatured: false,
    views: 0,
  },
  {
    key: "rejected_camera",
    title: "Canon DSLR Bundle (Unverified Serial)",
    description:
      "Older DSLR camera body with 18-55mm kit lens. Listing was rejected because photos were blurry and did not show the actual unit.",
    imageUrl:
      "https://images.unsplash.com/photo-1502920917128-1aa500764cbd?auto=format&fit=crop&w=900&q=80",
    price: 22000,
    categorySlug: "cameras-photography",
    condition: "used",
    location: "GEC Circle, Chattogram",
    sellerKey: "seller_farhana",
    status: "rejected",
    isFeatured: false,
    views: 0,
    rejectionReason:
      "Please upload clearer original photos showing the camera body and lens condition.",
  },
  {
    key: "sold_keyboard",
    title: "Keychron K2 Mechanical Keyboard (Brown Switches)",
    description:
      "Compact 75% wireless mechanical keyboard with RGB backlight and Mac/Windows keycaps. Gently used for 6 months.",
    imageUrl:
      "https://images.unsplash.com/photo-1587829741301-dc798b83add3?auto=format&fit=crop&w=900&q=80",
    price: 5800,
    categorySlug: "electronics",
    condition: "like-new",
    location: "Mirpur, Dhaka",
    sellerKey: "seller_rahim",
    status: "sold",
    isFeatured: false,
    views: 164,
  },
  {
    key: "sold_backpack",
    title: "Minimalist Waterproof Laptop Backpack (15.6-inch)",
    description:
      "Padded laptop compartment with anti-theft back pocket and rain-resistant fabric. Ideal for daily university or office commute.",
    imageUrl:
      "https://images.unsplash.com/photo-1553062407-98eeb64c6a62?auto=format&fit=crop&w=900&q=80",
    price: 1950,
    categorySlug: "fashion-accessories",
    condition: "like-new",
    location: "Agrabad, Chattogram",
    sellerKey: "seller_farhana",
    status: "sold",
    isFeatured: false,
    views: 83,
  },
];

function getSeedPassword(): string {
  const password = process.env.DEMO_USER_PASSWORD?.trim();
  if (!password || password.length < 8) {
    throw new Error(
      "DEMO_USER_PASSWORD is missing or shorter than 8 characters. Set DEMO_USER_PASSWORD in your backend .env before running the seed script."
    );
  }

  return password;
}

async function ensureUser(
  auth: Awaited<ReturnType<typeof initAuth>>,
  spec: SeedUserSpec,
  seedPassword: string
): Promise<{ id: string; created: boolean }> {
  const usersCollection = getDb().collection(USER_COLLECTION);
  const existing = await usersCollection.findOne({ email: spec.email });

  if (existing) {
    // Preserve existing accounts without modifying or overwriting any field.
    return { id: String(existing._id), created: false };
  }

  const result = await auth.api.signUpEmail({
    body: {
      name: spec.name,
      email: spec.email,
      password: seedPassword,
    },
  });

  const userId = result.user.id;
  await usersCollection.updateOne(
    { _id: new ObjectId(userId) },
    {
      $set: {
        phone: spec.phone,
        address: spec.address,
        role: spec.role,
        sellerStatus: spec.sellerStatus ?? null,
        businessName: spec.businessName ?? null,
        businessDescription: spec.businessDescription ?? null,
        isBanned: false,
        emailVerified: true,
        updatedAt: new Date(),
      },
    }
  );

  return { id: userId, created: true };
}

async function runSeed(): Promise<void> {
  const seedPassword = getSeedPassword();
  const auth = await initAuth();

  console.log(
    `Starting idempotent marketplace seed on database "${env.MONGODB_NAME}"...`
  );

  // 1. Seed users through Better Auth (idempotent; never overwrites existing records).
  const userIds = new Map<string, string>();
  let usersCreated = 0;

  for (const spec of INITIAL_USERS) {
    const res = await ensureUser(auth, spec, seedPassword);
    userIds.set(spec.key, res.id);
    if (res.created) {
      usersCreated += 1;
    }
  }

  const adminObjId = new Types.ObjectId(userIds.get("admin")!);
  const sellerPendingObjId = new Types.ObjectId(userIds.get("seller_pending")!);
  const sellerRahimObjId = new Types.ObjectId(userIds.get("seller_rahim")!);
  const sellerFarhanaObjId = new Types.ObjectId(userIds.get("seller_farhana")!);
  const buyerNusratObjId = new Types.ObjectId(userIds.get("buyer_nusrat")!);
  const buyerArifObjId = new Types.ObjectId(userIds.get("buyer_arif")!);

  // 2. Seed seller applications (idempotent per user + status).
  let applicationsCreated = 0;
  const appSeeds = [
    {
      userId: sellerRahimObjId,
      businessName: "Dhaka Gadget Hub",
      businessDescription:
        "Verified pre-owned laptops, smartphones, and electronics in Mirpur, Dhaka.",
      nidOrDocument: "NID-DHAKA-199412301",
      status: "approved" as const,
      reviewedBy: adminObjId,
      reviewedAt: new Date(Date.now() - 10 * 24 * 60 * 60 * 1000),
    },
    {
      userId: sellerFarhanaObjId,
      businessName: "Chattogram Home & Craft",
      businessDescription:
        "Quality second-hand furniture, books, and home essentials from Chattogram.",
      nidOrDocument: "NID-CTG-199645202",
      status: "approved" as const,
      reviewedBy: adminObjId,
      reviewedAt: new Date(Date.now() - 8 * 24 * 60 * 60 * 1000),
    },
    {
      userId: sellerPendingObjId,
      businessName: "Sylhet Everyday Goods",
      businessDescription:
        "Community seller specializing in kitchen appliances and home tools in Sylhet.",
      nidOrDocument: "NID-SYL-199878303",
      status: "pending" as const,
      reviewedBy: null,
      reviewedAt: null,
    },
  ];

  for (const app of appSeeds) {
    const existingApp = await SellerApplication.findOne({
      userId: app.userId,
      status: app.status,
    }).lean();
    if (!existingApp) {
      await SellerApplication.create(app);
      applicationsCreated += 1;
    }
  }

  // 3. Seed categories (idempotent by slug).
  const categoryIds = new Map<string, Types.ObjectId>();
  let categoriesCreated = 0;

  for (const cat of INITIAL_CATEGORIES) {
    const existing = await Category.findOne({ slug: cat.slug }).lean();
    if (existing) {
      categoryIds.set(cat.slug, existing._id);
    } else {
      const created = await Category.create({
        name: cat.name,
        slug: cat.slug,
        description: cat.description,
        image: cat.image,
        isActive: true,
      });
      categoryIds.set(cat.slug, created._id);
      categoriesCreated += 1;
    }
  }

  // 4. Seed listings (idempotent by sellerId + title).
  const listingIds = new Map<string, Types.ObjectId>();
  let listingsCreated = 0;

  for (const item of INITIAL_LISTINGS) {
    const sellerId = new Types.ObjectId(userIds.get(item.sellerKey)!);
    const categoryId = categoryIds.get(item.categorySlug)!;
    const existing = await Listing.findOne({
      sellerId,
      title: item.title,
    }).lean();

    if (existing) {
      listingIds.set(item.key, existing._id);
      continue;
    }

    const created = await Listing.create({
      title: item.title,
      description: item.description,
      images: [{ url: item.imageUrl, fileId: null }],
      price: item.price,
      categoryId,
      condition: item.condition,
      location: item.location,
      sellerId,
      status: item.status,
      rejectionReason: item.rejectionReason ?? null,
      reviewedBy:
        item.status === "approved" ||
        item.status === "rejected" ||
        item.status === "sold"
          ? adminObjId
          : null,
      reviewedAt:
        item.status === "approved" ||
        item.status === "rejected" ||
        item.status === "sold"
          ? new Date(Date.now() - 5 * 24 * 60 * 60 * 1000)
          : null,
      isFeatured: Boolean(item.isFeatured),
      views: item.views,
    });
    listingIds.set(item.key, created._id);
    listingsCreated += 1;
  }

  // 5. Seed orders + verified payments for sold listings (idempotent by listingId).
  const orderSeeds = [
    {
      key: "order_keyboard",
      listingKey: "sold_keyboard",
      buyerId: buyerNusratObjId,
      sellerId: sellerRahimObjId,
      amount: 5800,
      status: "delivered" as const,
      paymentStatus: "paid" as const,
      method: "sslcommerz" as const,
      transactionId: "AB-SSL-K2KEY2026001",
      gatewaySessionId: "ssl_session_k2key001",
      gatewayTransactionId: "ssl_txn_k2key001",
      shippingAddress: {
        fullName: "Nusrat Jahan",
        phone: "01614-000301",
        addressLine: "House 22, Road 11, Banani",
        city: "Dhaka",
        postalCode: "1213",
        notes: "Please call before delivery.",
      },
      shippedAt: new Date(Date.now() - 4 * 24 * 60 * 60 * 1000),
      deliveredAt: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000),
    },
    {
      key: "order_backpack",
      listingKey: "sold_backpack",
      buyerId: buyerArifObjId,
      sellerId: sellerFarhanaObjId,
      amount: 1950,
      status: "confirmed" as const,
      paymentStatus: "paid" as const,
      method: "stripe" as const,
      transactionId: "AB-STR-BPACK2026002",
      gatewaySessionId: "cs_bpack002",
      gatewayTransactionId: "pi_bpack002",
      shippingAddress: {
        fullName: "Arifur Rahman",
        phone: "01515-000302",
        addressLine: "Holding 18, Shaheb Bazar",
        city: "Rajshahi",
        postalCode: "6100",
        notes: null,
      },
      shippedAt: null,
      deliveredAt: null,
    },
  ];

  const orderIds = new Map<string, Types.ObjectId>();
  let ordersCreated = 0;
  let paymentsCreated = 0;

  for (const ord of orderSeeds) {
    const listingId = listingIds.get(ord.listingKey)!;
    const listingSpec = INITIAL_LISTINGS.find((l) => l.key === ord.listingKey)!;

    let orderDoc = await Order.findOne({ listingId }).lean();
    if (!orderDoc) {
      const created = await Order.create({
        buyerId: ord.buyerId,
        sellerId: ord.sellerId,
        listingId,
        listingSnapshot: {
          title: listingSpec.title,
          price: listingSpec.price,
          imageUrl: listingSpec.imageUrl,
        },
        amount: ord.amount,
        status: ord.status,
        paymentStatus: ord.paymentStatus,
        shippingAddress: ord.shippingAddress,
        shippedAt: ord.shippedAt,
        deliveredAt: ord.deliveredAt,
        cancelledAt: null,
        cancelledBy: null,
      });
      orderDoc = created.toObject();
      ordersCreated += 1;
    }
    orderIds.set(ord.key, orderDoc._id);

    const existingPayment = await Payment.findOne({
      transactionId: ord.transactionId,
    }).lean();
    if (!existingPayment) {
      await Payment.create({
        orderId: orderDoc._id,
        buyerId: ord.buyerId,
        transactionId: ord.transactionId,
        amount: ord.amount,
        currency: "BDT",
        method: ord.method,
        status: "paid",
        gatewaySessionId: ord.gatewaySessionId,
        gatewayTransactionId: ord.gatewayTransactionId,
        gatewayResponse: { status: "VALID", currency: "BDT" },
        verifiedAt: new Date(Date.now() - 5 * 24 * 60 * 60 * 1000),
      });
      paymentsCreated += 1;
    }
  }

  // 6. Seed review for the delivered order (idempotent by orderId).
  let reviewsCreated = 0;
  const deliveredOrderId = orderIds.get("order_keyboard")!;
  const existingReview = await Review.findOne({
    orderId: deliveredOrderId,
  }).lean();
  if (!existingReview) {
    await Review.create({
      orderId: deliveredOrderId,
      reviewerId: buyerNusratObjId,
      sellerId: sellerRahimObjId,
      listingId: listingIds.get("sold_keyboard")!,
      rating: 5,
      comment:
        "Keyboard arrived in like-new condition with fast delivery inside Dhaka. Highly recommended seller!",
    });
    reviewsCreated += 1;
  }

  // 7. Seed wishlist records (idempotent by userId + listingId).
  const wishlistSeeds = [
    { userId: buyerNusratObjId, listingKey: "thinkpad" },
    { userId: buyerNusratObjId, listingKey: "chair" },
    { userId: buyerArifObjId, listingKey: "bicycle" },
    { userId: buyerArifObjId, listingKey: "books_bundle" },
  ];
  let wishlistsCreated = 0;

  for (const w of wishlistSeeds) {
    const listingId = listingIds.get(w.listingKey)!;
    const existing = await WishlistItem.findOne({
      userId: w.userId,
      listingId,
    }).lean();
    if (!existing) {
      await WishlistItem.create({ userId: w.userId, listingId });
      wishlistsCreated += 1;
    }
  }

  console.log("\nMarketplace seed completed successfully.");
  console.log(`Target database: "${env.MONGODB_NAME}"`);
  console.log("Created in this run:");
  console.log(`  - user: ${usersCreated}`);
  console.log(`  - sellerApplications: ${applicationsCreated}`);
  console.log(`  - categories: ${categoriesCreated}`);
  console.log(`  - listings: ${listingsCreated}`);
  console.log(`  - orders: ${ordersCreated}`);
  console.log(`  - payments: ${paymentsCreated}`);
  console.log(`  - reviews: ${reviewsCreated}`);
  console.log(`  - wishlists: ${wishlistsCreated}`);
  console.log(
    "\nAccount emails (password read from DEMO_USER_PASSWORD — not printed):"
  );
  for (const user of INITIAL_USERS) {
    console.log(
      `  - ${user.email} [role=${user.role}${user.sellerStatus ? `, sellerStatus=${user.sellerStatus}` : ""}]`
    );
  }
}

runSeed()
  .catch((error: unknown) => {
    console.error(
      "Marketplace seed failed:",
      error instanceof Error ? error.message : String(error)
    );
    process.exitCode = 1;
  })
  .finally(async () => {
    await disconnectDatabase();
  });
