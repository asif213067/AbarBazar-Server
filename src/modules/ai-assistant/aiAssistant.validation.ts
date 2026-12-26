import { z } from "zod";

const historyMessageSchema = z
  .object({
    role: z.enum(["user", "assistant"]),
    content: z.string().trim().min(1).max(800),
  })
  .strict();

export const assistantChatSchema = z
  .object({
    message: z
      .string()
      .trim()
      .min(2, "Message must be at least 2 characters")
      .max(1000, "Message must be at most 1000 characters"),
    history: z
      .array(historyMessageSchema)
      .max(10, "Conversation history can contain at most 10 messages")
      .optional(),
  })
  .strict();
