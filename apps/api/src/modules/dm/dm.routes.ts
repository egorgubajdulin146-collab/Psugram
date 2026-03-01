import { Router } from "express";
import multer from "multer";
import { z } from "zod";
import { env } from "../../config/env";
import { requireAuth } from "../../shared/middleware/auth";
import { createRateLimiter } from "../../shared/middleware/rateLimit";
import { appendAuditLog } from "../../shared/utils/audit";
import { asyncHandler } from "../../shared/utils/http";
import { publishDmUpdated } from "../../shared/realtime/wsHub";
import {
  deleteDmConversation,
  deleteDmMessage,
  editDmMessage,
  getAttachmentDownload,
  getDmParticipantsForUser,
  getDmMessages,
  listDms,
  openDm,
  searchDmMessages,
  sendDmAttachment,
  sendDmMessage,
  toggleDmMessageReaction
} from "./dm.service";
import {
  editMessageSchema,
  getDmMessagesQuerySchema,
  openDmSchema,
  searchDmMessagesQuerySchema,
  sendMessageSchema,
  toggleReactionSchema,
  uploadAttachmentMetaSchema
} from "./dm.schemas";

const dmIdParamsSchema = z.object({ dmId: z.string().trim().min(8).max(64) });
const attachmentIdParamsSchema = z.object({
  attachmentId: z.string().trim().min(8).max(128)
});
const messageParamsSchema = z.object({
  dmId: z.string().trim().min(8).max(64),
  messageId: z.string().trim().min(8).max(128)
});
const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: Math.max(env.MAX_ATTACHMENT_MB, env.MAX_VOICE_ATTACHMENT_MB) * 1024 * 1024
  }
});
const messageSendLimiter = createRateLimiter({
  keyPrefix: "dm-send-message",
  windowMs: 10_000,
  maxHits: 30
});
const attachmentSendLimiter = createRateLimiter({
  keyPrefix: "dm-send-attachment",
  windowMs: 60_000,
  maxHits: 20
});

export const dmRouter = Router();

dmRouter.use(requireAuth);

dmRouter.post(
  "/open",
  asyncHandler(async (req, res) => {
    const parsed = openDmSchema.parse(req.body);
    const result = openDm(req.authUser!.userId, parsed.tag);
    publishDmUpdated({
      dmId: result.dm.id,
      userIds: [req.authUser!.userId, result.dm.peer.id],
      reason: "open",
      actorUserId: req.authUser!.userId
    });
    res.status(201).json(result);
  })
);

dmRouter.get(
  "/",
  asyncHandler(async (req, res) => {
    const result = listDms(req.authUser!.userId);
    res.json(result);
  })
);

dmRouter.get(
  "/:dmId/messages",
  asyncHandler(async (req, res) => {
    const { dmId } = dmIdParamsSchema.parse(req.params);
    const query = getDmMessagesQuerySchema.parse(req.query);
    const participants = getDmParticipantsForUser(req.authUser!.userId, dmId);
    const result = getDmMessages(req.authUser!.userId, dmId, {
      limit: query.limit,
      beforeCursor: query.before
    });
    if (result.readStateChanged) {
      publishDmUpdated({
        dmId,
        userIds: [participants.userAId, participants.userBId],
        reason: "read",
        actorUserId: req.authUser!.userId
      });
    }

    const { readStateChanged: _readStateChanged, ...responseBody } = result;
    res.json(responseBody);
  })
);

dmRouter.post(
  "/:dmId/messages",
  messageSendLimiter,
  asyncHandler(async (req, res) => {
    const { dmId } = dmIdParamsSchema.parse(req.params);
    const participants = getDmParticipantsForUser(req.authUser!.userId, dmId);
    const { content, type, replyToMessageId, e2eePayloadJson, clientGroupId, clientGroupOrder } =
      sendMessageSchema.parse(req.body);
    const result = sendDmMessage(req.authUser!.userId, dmId, {
      content: content?.trim() ?? "",
      type,
      replyToMessageId,
      e2eePayloadJson,
      clientGroupId,
      clientGroupOrder
    });
    appendAuditLog("dm.message.send", {
      userId: req.authUser!.userId,
      meta: {
        dmId,
        messageId: result.message.id,
        type,
        replyToMessageId: replyToMessageId ?? null,
        isE2ee: Boolean(e2eePayloadJson)
      }
    });
    publishDmUpdated({
      dmId,
      userIds: [participants.userAId, participants.userBId],
      reason: "message.send",
      actorUserId: req.authUser!.userId,
      messageId: result.message.id
    });
    res.status(201).json(result);
  })
);

dmRouter.post(
  "/:dmId/attachments",
  attachmentSendLimiter,
  upload.single("file"),
  asyncHandler(async (req, res) => {
    const { dmId } = dmIdParamsSchema.parse(req.params);
    const participants = getDmParticipantsForUser(req.authUser!.userId, dmId);

    if (!req.file) {
      res.status(400).json({ message: "Attachment is required" });
      return;
    }

    const meta = uploadAttachmentMetaSchema.parse(req.body);

    const result = await sendDmAttachment(req.authUser!.userId, dmId, req.file, {
      messageType: meta.messageType,
      replyToMessageId: meta.replyToMessageId,
      isE2ee: meta.isE2ee,
      e2eePayloadJson: meta.e2eePayloadJson,
      clientGroupId: meta.clientGroupId,
      clientGroupOrder: meta.clientGroupOrder,
      originalMimeType: meta.originalMimeType,
      durationSec: meta.durationSec,
      waveform: meta.waveform
    });
    appendAuditLog("dm.attachment.send", {
      userId: req.authUser!.userId,
      meta: {
        dmId,
        messageId: result.message.id,
        replyToMessageId: meta.replyToMessageId ?? null,
        attachmentId: result.message.attachment.id,
        mimeType: result.message.attachment.mimeType,
        sizeBytes: result.message.attachment.sizeBytes,
        isE2ee: Boolean(meta.isE2ee)
      }
    });
    publishDmUpdated({
      dmId,
      userIds: [participants.userAId, participants.userBId],
      reason: "attachment.send",
      actorUserId: req.authUser!.userId,
      messageId: result.message.id
    });
    res.status(201).json(result);
  })
);

dmRouter.get(
  "/:dmId/messages/search",
  asyncHandler(async (req, res) => {
    const { dmId } = dmIdParamsSchema.parse(req.params);
    const query = searchDmMessagesQuerySchema.parse(req.query);
    const result = searchDmMessages(req.authUser!.userId, dmId, query.q, {
      limit: query.limit,
      beforeCursor: query.before
    });
    res.json(result);
  })
);

dmRouter.get(
  "/attachments/:attachmentId/download",
  asyncHandler(async (req, res) => {
    const { attachmentId } = attachmentIdParamsSchema.parse(req.params);
    const result = await getAttachmentDownload(req.authUser!.userId, attachmentId);
    const encodedName = encodeURIComponent(result.downloadName);
    res.type(result.mimeType);
    res.setHeader("Content-Disposition", `inline; filename*=UTF-8''${encodedName}`);
    res.setHeader("Cache-Control", "private, no-store");
    res.send(result.fileBuffer);
  })
);

dmRouter.delete(
  "/:dmId/messages/:messageId",
  asyncHandler(async (req, res) => {
    const { dmId, messageId } = messageParamsSchema.parse(req.params);
    const participants = getDmParticipantsForUser(req.authUser!.userId, dmId);
    const result = await deleteDmMessage(req.authUser!.userId, dmId, messageId);
    appendAuditLog("dm.message.delete", {
      userId: req.authUser!.userId,
      meta: { dmId, messageId }
    });
    publishDmUpdated({
      dmId,
      userIds: [participants.userAId, participants.userBId],
      reason: "message.delete",
      actorUserId: req.authUser!.userId,
      messageId
    });
    res.json(result);
  })
);

dmRouter.patch(
  "/:dmId/messages/:messageId",
  asyncHandler(async (req, res) => {
    const { dmId, messageId } = messageParamsSchema.parse(req.params);
    const participants = getDmParticipantsForUser(req.authUser!.userId, dmId);
    const parsed = editMessageSchema.parse(req.body);
    const result = editDmMessage(req.authUser!.userId, dmId, messageId, parsed.content);
    appendAuditLog("dm.message.edit", {
      userId: req.authUser!.userId,
      meta: { dmId, messageId }
    });
    publishDmUpdated({
      dmId,
      userIds: [participants.userAId, participants.userBId],
      reason: "message.edit",
      actorUserId: req.authUser!.userId,
      messageId
    });
    res.json(result);
  })
);

dmRouter.post(
  "/:dmId/messages/:messageId/reactions/toggle",
  asyncHandler(async (req, res) => {
    const { dmId, messageId } = messageParamsSchema.parse(req.params);
    const participants = getDmParticipantsForUser(req.authUser!.userId, dmId);
    const { emoji } = toggleReactionSchema.parse(req.body);
    const result = toggleDmMessageReaction(req.authUser!.userId, dmId, messageId, emoji);
    appendAuditLog("dm.message.reaction.toggle", {
      userId: req.authUser!.userId,
      meta: { dmId, messageId, emoji }
    });
    publishDmUpdated({
      dmId,
      userIds: [participants.userAId, participants.userBId],
      reason: "reaction.toggle",
      actorUserId: req.authUser!.userId,
      messageId
    });
    res.json(result);
  })
);

dmRouter.delete(
  "/:dmId",
  asyncHandler(async (req, res) => {
    const { dmId } = dmIdParamsSchema.parse(req.params);
    const participants = getDmParticipantsForUser(req.authUser!.userId, dmId);
    const result = await deleteDmConversation(req.authUser!.userId, dmId);
    appendAuditLog("dm.conversation.delete", {
      userId: req.authUser!.userId,
      meta: { dmId }
    });
    publishDmUpdated({
      dmId,
      userIds: [participants.userAId, participants.userBId],
      reason: "conversation.delete",
      actorUserId: req.authUser!.userId
    });
    res.json(result);
  })
);
