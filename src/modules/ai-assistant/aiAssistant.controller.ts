import type { RequestHandler } from "express";
import { sendResponse } from "../../utils/sendResponse.js";
import { chatWithAssistant } from "./aiAssistant.service.js";
import type { AssistantChatInput } from "./aiAssistant.types.js";

export const assistantChatHandler: RequestHandler = async (req, res, next) => {
  try {
    const result = await chatWithAssistant(req.body as AssistantChatInput);

    sendResponse(
      res,
      200,
      "AbarBazar Assistant response generated successfully",
      result
    );
  } catch (error) {
    next(error);
  }
};
