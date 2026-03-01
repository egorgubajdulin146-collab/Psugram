import { Router } from "express";
import { requireAuth } from "../../shared/middleware/auth";
import { SYSTEM_EMOJIS } from "./emoji.data";

export const emojiRouter = Router();

emojiRouter.get("/", requireAuth, (_req, res) => {
  res.json({ emojis: SYSTEM_EMOJIS });
});
