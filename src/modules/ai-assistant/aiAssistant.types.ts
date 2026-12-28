import type { ListingCondition } from "../listings/listing.model.js";

export type AssistantMessageRole = "user" | "assistant";

export interface AssistantHistoryMessage {
  role: AssistantMessageRole;
  content: string;
}

export interface AssistantChatInput {
  message: string;
  history?: AssistantHistoryMessage[] | undefined;
}

export interface GroundedListingSummary {
  id: string;
  title: string;
  price: number;
  condition: ListingCondition;
  location: string;
  category: string | null;
  sellerName: string;
  description: string;
  imageUrl: string | null;
}

export interface AssistantChatResult {
  reply: string;
  recommendedListings: GroundedListingSummary[];
  exactMatchFound: boolean;
  model: string;
}
