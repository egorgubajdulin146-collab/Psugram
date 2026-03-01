import { z } from "zod";

export const openDmSchema = z.object({
  tag: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9_]{3,20}#\d{5}$/, "Expected format login#12345")
});

export const sendMessageSchema = z.object({
  content: z.string().trim().max(2000).optional(),
  type: z.enum(["text", "gif"]).default("text"),
  replyToMessageId: z.string().trim().min(8).max(128).optional(),
  e2eePayloadJson: z.string().min(1).max(64_000).optional(),
  clientGroupId: z.string().trim().min(6).max(128).optional(),
  clientGroupOrder: z.number().int().min(0).max(99).optional()
}).refine((input) => {
  const hasPlainContent = typeof input.content === "string" && input.content.trim().length > 0;
  const hasE2eePayload = typeof input.e2eePayloadJson === "string" && input.e2eePayloadJson.length > 0;
  return hasPlainContent || hasE2eePayload;
}, {
  message: "Either content or e2eePayloadJson is required"
});

export const getDmMessagesQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(100).default(40),
  before: z.string().trim().min(1).max(256).optional()
});

export const searchDmMessagesQuerySchema = z.object({
  q: z.string().trim().min(1).max(120),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  before: z.string().trim().min(1).max(256).optional()
});

export const editMessageSchema = z.object({
  content: z.string().trim().min(1).max(2000)
});

export const toggleReactionSchema = z.object({
  emoji: z
    .string()
    .trim()
    .min(1)
    .max(16)
    .refine((value) => !/\s/.test(value), "Emoji must not contain spaces")
});

export const uploadAttachmentMetaSchema = z.object({
  messageType: z.enum(["attachment", "image", "voice", "video_note"]).default("attachment"),
  replyToMessageId: z.string().trim().min(8).max(128).optional(),
  isE2ee: z
    .union([z.string(), z.boolean()])
    .optional()
    .transform((value) => value === true || value === "true"),
  e2eePayloadJson: z.string().min(1).max(64_000).optional(),
  clientGroupId: z.string().trim().min(6).max(128).optional(),
  clientGroupOrder: z
    .union([z.string(), z.number()])
    .optional()
    .transform((value) => {
      if (value === undefined) {
        return undefined;
      }
      const parsed = typeof value === "string" ? Number(value) : value;
      if (!Number.isFinite(parsed)) {
        return undefined;
      }
      return Math.max(0, Math.min(99, Math.floor(parsed)));
    }),
  originalMimeType: z.string().trim().min(1).max(255).optional(),
  durationSec: z
    .union([z.string(), z.number()])
    .optional()
    .transform((value) => {
      if (value === undefined) {
        return undefined;
      }

      const numberValue = typeof value === "string" ? Number(value) : value;
      if (!Number.isFinite(numberValue) || numberValue < 0 || numberValue > 3600) {
        return undefined;
      }

      return numberValue;
    }),
  waveform: z
    .string()
    .optional()
    .transform((value) => {
      if (!value) {
        return undefined;
      }

      try {
        const parsed = JSON.parse(value) as unknown;
        if (!Array.isArray(parsed)) {
          return undefined;
        }

        const normalized = parsed
          .map((item) => Number(item))
          .filter((item) => Number.isFinite(item))
          .map((item) => Math.max(0, Math.min(1, item)))
          .slice(0, 120);

        return normalized.length > 0 ? normalized : undefined;
      } catch {
        return undefined;
      }
    })
}).refine(
  (input) => !input.isE2ee || typeof input.e2eePayloadJson === "string",
  {
    message: "e2eePayloadJson is required when isE2ee is enabled"
  }
);
