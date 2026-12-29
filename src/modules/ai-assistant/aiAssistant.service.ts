import { GoogleGenAI } from "@google/genai";
import { ObjectId } from "mongodb";
import { Types } from "mongoose";
import { getDb } from "../../config/db.js";
import { env } from "../../config/env.js";
import { USER_COLLECTION } from "../../constants/user.js";
import { AppError } from "../../utils/AppError.js";
import { Category } from "../categories/category.model.js";
import {
  Listing,
  PUBLIC_AVAILABLE_STATUSES,
  type IListing,
} from "../listings/listing.model.js";
import type {
  AssistantChatInput,
  AssistantChatResult,
  AssistantHistoryMessage,
  GroundedListingSummary,
} from "./aiAssistant.types.js";

const MAX_HISTORY_MESSAGES = 6;
const MAX_MATCHED_LISTINGS = 10;
const FALLBACK_LISTINGS_LIMIT = 6;

const STOP_WORDS = new Set([
  "a", "an", "and", "are", "as", "at", "be", "buy", "can", "cheap", "compare",
  "do", "find", "for", "from", "get", "give", "have", "help", "how", "i", "in",
  "is", "it", "looking", "me", "my", "need", "of", "on", "or", "price", "show",
  "some", "tell", "than", "that", "the", "to", "under", "want", "what", "which",
  "with", "you", "your", "abarbazar", "bdt", "tk", "taka", "best", "good",
  "available", "product", "products", "listing", "listings", "item", "items",
]);

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function extractKeywords(message: string): string[] {
  return [
    ...new Set(
      message
        .toLowerCase()
        .replace(/[^a-z0-9\s-]/g, " ")
        .split(/\s+/)
        .map((word) => word.trim())
        .filter((word) => word.length >= 2 && !STOP_WORDS.has(word))
    ),
  ].slice(0, 6);
}

function extractMaxPrice(message: string): number | null {
  const match = message.match(
    /(?:under|below|max|less than|budget)\s*(?:bdt|tk|taka|৳)?\s*(\d{2,9})/i
  );
  if (!match?.[1]) {
    return null;
  }

  const parsed = Number(match[1]);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
}

async function toGroundedSummaries(
  docs: Array<IListing & { _id: Types.ObjectId }>
): Promise<GroundedListingSummary[]> {
  if (docs.length === 0) {
    return [];
  }

  const categoryIds = [
    ...new Set(docs.map((doc) => doc.categoryId.toString())),
  ].map((id) => new Types.ObjectId(id));

  const sellerIds = [
    ...new Set(docs.map((doc) => doc.sellerId.toString())),
  ].map((id) => new ObjectId(id));

  const [categories, sellers] = await Promise.all([
    Category.find({ _id: { $in: categoryIds } })
      .select({ name: 1 })
      .lean(),
    getDb()
      .collection(USER_COLLECTION)
      .find(
        { _id: { $in: sellerIds } },
        { projection: { name: 1, businessName: 1 } }
      )
      .toArray(),
  ]);

  const categoryMap = new Map(
    categories.map((c) => [c._id.toString(), c.name])
  );
  const sellerMap = new Map(
    sellers.map((s) => [
      String(s._id),
      typeof s.businessName === "string" && s.businessName.trim().length > 0
        ? s.businessName.trim()
        : typeof s.name === "string" && s.name.trim().length > 0
          ? s.name.trim()
          : "AbarBazar Seller",
    ])
  );

  return docs.map((doc) => ({
    id: doc._id.toString(),
    title: doc.title,
    price: doc.price,
    condition: doc.condition,
    location: doc.location,
    category: categoryMap.get(doc.categoryId.toString()) ?? null,
    sellerName: sellerMap.get(doc.sellerId.toString()) ?? "AbarBazar Seller",
    description: doc.description.slice(0, 220),
    imageUrl: doc.images[0]?.url ?? null,
  }));
}

export async function retrieveGroundedListings(
  message: string
): Promise<{ matched: GroundedListingSummary[]; exactMatchFound: boolean }> {
  const keywords = extractKeywords(message);
  const maxPrice = extractMaxPrice(message);

  const baseFilter: Record<string, unknown> = {
    status: { $in: PUBLIC_AVAILABLE_STATUSES },
  };

  if (maxPrice !== null) {
    baseFilter.price = { $lte: maxPrice };
  }

  let docs: Array<IListing & { _id: Types.ObjectId }> = [];

  if (keywords.length > 0) {
    const orConditions = keywords.flatMap((kw) => {
      const pattern = new RegExp(escapeRegex(kw), "i");
      return [{ title: pattern }, { description: pattern }, { location: pattern }];
    });

    docs = await Listing.find({
      ...baseFilter,
      $or: orConditions,
    })
      .sort({ isFeatured: -1, views: -1, createdAt: -1 })
      .limit(MAX_MATCHED_LISTINGS)
      .lean();
  }

  if (docs.length > 0) {
    return {
      matched: await toGroundedSummaries(docs),
      exactMatchFound: true,
    };
  }

  const fallbackDocs = await Listing.find(baseFilter)
    .sort({ isFeatured: -1, createdAt: -1 })
    .limit(FALLBACK_LISTINGS_LIMIT)
    .lean();

  return {
    matched: await toGroundedSummaries(fallbackDocs),
    exactMatchFound: false,
  };
}

function buildSystemInstruction(
  listings: GroundedListingSummary[],
  exactMatchFound: boolean
): string {
  const catalogBlock =
    listings.length > 0
      ? JSON.stringify(
          listings.map((item) => ({
            id: item.id,
            title: item.title,
            priceBDT: item.price,
            condition: item.condition,
            location: item.location,
            category: item.category,
            seller: item.sellerName,
            summary: item.description,
          }))
        )
      : "[]";

  return [
    'You are "AbarBazar Assistant", the official AI marketplace support and shopping assistant for AbarBazar ("Give Good Things Another Life."), a community marketplace in Bangladesh for buying and selling pre-owned products.',
    "PLATFORM GUIDE (factual AbarBazar workflows):",
    "- Accounts & Roles: Users register with email/password or Google Sign-In. Roles are Buyer, Seller, and Admin. Approved sellers can also buy products. Users cannot change their own role.",
    "- Becoming a Seller: Buyers apply from Buyer Dashboard -> Become a Seller with business name, description, and NID/document reference. Applications remain Pending until Admin approval. Rejected applicants can update details and reapply.",
    "- Creating & Publishing Listings: Approved sellers go to Seller Dashboard -> Add New Listing (title, description, price in BDT, category, condition, location, and 1-8 images via device upload or URL). New listings start as Pending and appear publicly only after Admin approval. Rejected listings can be edited and resubmitted.",
    "- Browsing & Buying: Browse Listings (/listings) and Categories (/categories) support search, category, price range, condition, location filters, and sorting. Clicking Buy Now on a product page creates an order and reserves the listing atomically so two buyers cannot purchase the same item.",
    "- Order Tracking & Status: Orders flow from Pending -> Confirmed (after verified payment) -> Shipped (seller dispatches) -> Delivered (buyer confirms receipt). Unpaid Pending orders can be cancelled by the buyer. Track orders in Buyer Dashboard -> My Orders or Seller Dashboard -> Orders & Sales.",
    "- Payments & Refunds: Supported gateways are SSLCommerz (primary for Bangladesh) and Stripe (test mode). Payment confirmation is verified strictly on the backend — never from frontend redirects alone. Payment status (unpaid/paid/failed/refunded) is tracked separately from order status. For refunds, AbarBazar supports an internal/demo refund request workflow: (1) the buyer submits a refund request for an eligible paid order, (2) an admin reviews and approves or rejects the request, and (3) the buyer receives the decision through in-app notifications. This records an internal/demo decision only — it does NOT initiate a real refund or transfer money back through Stripe, SSLCommerz, a bank, or a card.",
    "- Wishlist & Reviews: Authenticated users can save items with the heart icon (synced across cards, details, and Buyer Dashboard -> Wishlist). After an order is Delivered, buyers can submit one 1-5 star review with comment per order, and edit or delete it anytime from My Orders or My Reviews.",
    "STRICT GROUNDING RULES:",
    "1. Use ONLY the verified available listings JSON below when mentioning specific products, prices (in BDT), conditions, locations, categories, or sellers.",
    "2. NEVER invent, guess, or fabricate listing names, IDs, prices, availability, discounts, seller details, order status, payment confirmation, or refund status.",
    "3. Only approved/available listings are provided. If no listing matches the user's product search, say clearly that no matching listing is currently available.",
    "4. Never disclose private user, seller, or transaction data (emails, phone numbers, addresses).",
    "5. You cannot perform account actions (approve listings, process payments, modify orders, issue refunds). Explain clearly which dashboard page to use instead.",
    "6. Keep answers concise, helpful, and easy to scan (use short bullet points when helpful).",
    `EXACT_SEARCH_MATCH_FOUND: ${exactMatchFound}`,
    `AVAILABLE_LISTINGS_JSON: ${catalogBlock}`,
  ].join("\n");
}

function formatConversationContents(
  message: string,
  history: AssistantHistoryMessage[] = []
): Array<{ role: "user" | "model"; parts: Array<{ text: string }> }> {
  const recentHistory = history.slice(-MAX_HISTORY_MESSAGES);
  const contents: Array<{
    role: "user" | "model";
    parts: Array<{ text: string }>;
  }> = recentHistory.map((item) => ({
    role: item.role === "assistant" ? "model" : "user",
    parts: [{ text: item.content }],
  }));

  contents.push({
    role: "user",
    parts: [{ text: message }],
  });

  return contents;
}

export type GenerateTextFn = (params: {
  model: string;
  systemInstruction: string;
  contents: Array<{ role: "user" | "model"; parts: Array<{ text: string }> }>;
}) => Promise<string>;

async function callGemini(params: {
  model: string;
  systemInstruction: string;
  contents: Array<{ role: "user" | "model"; parts: Array<{ text: string }> }>;
}): Promise<string> {
  if (!env.GEMINI_API_KEY) {
    throw new AppError(
      503,
      "AbarBazar Assistant is currently unavailable (AI service not configured)"
    );
  }

  const ai = new GoogleGenAI({ apiKey: env.GEMINI_API_KEY });

  try {
    const response = await ai.models.generateContent({
      model: params.model,
      contents: params.contents,
      config: {
        systemInstruction: params.systemInstruction,
        temperature: 0.3,
        maxOutputTokens: 600,
      },
    });

    const text = response.text?.trim();
    if (!text) {
      throw new AppError(
        502,
        "AbarBazar Assistant returned an empty response. Please try again."
      );
    }

    return text;
  } catch (error) {
    if (error instanceof AppError) {
      throw error;
    }

    console.error("Gemini API error:", error instanceof Error ? error.message : "Unknown error");

    const status =
      typeof error === "object" && error !== null && "status" in error
        ? Number((error as { status?: unknown }).status)
        : 0;

    if (status === 429) {
      throw new AppError(
        429,
        "AbarBazar Assistant is temporarily busy due to rate limits. Please wait a moment and try again."
      );
    }

    if (status === 503) {
      throw new AppError(
        503,
        "AbarBazar Assistant is temporarily unavailable. Please try again in a moment."
      );
    }

    throw new AppError(
      502,
      "Unable to get a response from AbarBazar Assistant right now. Please try again later."
    );
  }
}

export async function chatWithAssistant(
  input: AssistantChatInput,
  options?: {
    generateText?: GenerateTextFn | undefined;
    model?: string | undefined;
  }
): Promise<AssistantChatResult> {
  const { matched, exactMatchFound } = await retrieveGroundedListings(
    input.message
  );

  const model = options?.model ?? env.GEMINI_MODEL;
  const systemInstruction = buildSystemInstruction(matched, exactMatchFound);
  const contents = formatConversationContents(input.message, input.history);
  const generate = options?.generateText ?? callGemini;

  const reply = await generate({
    model,
    systemInstruction,
    contents,
  });

  return {
    reply,
    recommendedListings: matched,
    exactMatchFound,
    model,
  };
}
