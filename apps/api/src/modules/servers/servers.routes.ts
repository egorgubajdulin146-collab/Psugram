import crypto from "node:crypto";
import path from "node:path";
import multer from "multer";
import { Router } from "express";
import { z } from "zod";
import { env } from "../../config/env";
import { db } from "../../db/client";
import { requireAuth } from "../../shared/middleware/auth";
import { publishServerUpdated } from "../../shared/realtime/wsHub";
import { isOnline } from "../../shared/utils/presence";
import { asyncHandler, HttpError } from "../../shared/utils/http";
import { generateId } from "../../shared/utils/id";
import { nowIso } from "../../shared/utils/time";
import { decryptMessageContent, encryptMessageContent } from "../../shared/utils/crypto";
import { decryptAttachmentBuffer, encryptAttachmentBuffer } from "../../shared/utils/crypto";
import { objectStorage } from "../../storage/objectStorage";
import { sanitizeFilename } from "../../storage/files";

const avatarUpload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 5 * 1024 * 1024
  }
});
const attachmentUpload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: Math.max(env.MAX_ATTACHMENT_MB, env.MAX_VOICE_ATTACHMENT_MB) * 1024 * 1024
  }
});

const createServerBodySchema = z.object({
  name: z.string().trim().min(2).max(60)
});

const createChannelSchema = z.object({
  name: z.string().trim().min(1).max(60),
  type: z.enum(["text", "voice"])
});

const serverIdParamsSchema = z.object({
  serverId: z.string().trim().min(8).max(128)
});

const memberParamsSchema = z.object({
  serverId: z.string().trim().min(8).max(128),
  userId: z.string().trim().min(8).max(128)
});

const inviteParamsSchema = z.object({
  code: z
    .string()
    .trim()
    .regex(/^[A-Za-z0-9]{5}$/)
});

const voiceJoinSchema = z.object({
  channelId: z.string().trim().min(8).max(128)
});

const voiceStateSchema = z.object({
  micMuted: z.boolean().optional(),
  deafened: z.boolean().optional(),
  isSpeaking: z.boolean().optional()
});

const muteMemberSchema = z.object({
  minutes: z.number().int().min(1).max(60 * 24 * 30).default(10)
});

const moveMemberSchema = z.object({
  channelId: z.string().trim().min(8).max(128)
});

const channelParamsSchema = z.object({
  serverId: z.string().trim().min(8).max(128),
  channelId: z.string().trim().min(8).max(128)
});

const serverMessageParamsSchema = z.object({
  serverId: z.string().trim().min(8).max(128),
  channelId: z.string().trim().min(8).max(128),
  messageId: z.string().trim().min(8).max(128)
});

const getServerChannelMessagesQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(100).default(40),
  before: z.string().trim().min(1).max(256).optional()
});

const sendServerChannelMessageSchema = z.object({
  content: z.string().trim().max(2000).min(1),
  type: z.enum(["text", "gif"]).default("text"),
  clientGroupId: z.string().trim().min(6).max(128).optional(),
  clientGroupOrder: z.number().int().min(0).max(99).optional()
});

const editServerChannelMessageSchema = z.object({
  content: z.string().trim().min(1).max(2000)
});

const toggleServerChannelReactionSchema = z.object({
  emoji: z
    .string()
    .trim()
    .min(1)
    .max(16)
    .refine((value) => !/\s/.test(value), "Emoji must not contain spaces")
});

const uploadServerAttachmentMetaSchema = z.object({
  messageType: z.enum(["attachment", "image", "voice", "video_note"]).default("attachment"),
  clientGroupId: z.string().trim().min(6).max(128).optional(),
  clientGroupOrder: z
    .union([z.string(), z.number()])
    .optional()
    .transform((value) => {
      if (value === undefined) return undefined;
      const parsed = typeof value === "string" ? Number(value) : value;
      if (!Number.isFinite(parsed)) return undefined;
      return Math.max(0, Math.min(99, Math.floor(parsed)));
    }),
  originalMimeType: z.string().trim().min(1).max(255).optional(),
  durationSec: z
    .union([z.string(), z.number()])
    .optional()
    .transform((value) => {
      if (value === undefined) return undefined;
      const parsed = typeof value === "string" ? Number(value) : value;
      if (!Number.isFinite(parsed) || parsed < 0 || parsed > 3600) return undefined;
      return parsed;
    }),
  waveform: z
    .string()
    .optional()
    .transform((value) => {
      if (!value) return undefined;
      try {
        const parsed = JSON.parse(value) as unknown;
        if (!Array.isArray(parsed)) return undefined;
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
});

type ServerRole = "admin" | "member";
type ChannelType = "text" | "voice";
type ServerTextMessageType = "text" | "gif" | "attachment" | "image" | "voice" | "video_note";

const DEFAULT_WELCOME_CHANNEL_NAME = "welcome";
const DEFAULT_TEXT_CHANNEL_NAMES = ["general", "random"] as const;
const DEFAULT_VOICE_CHANNEL_NAME = "Голосовой";
const WELCOME_PHRASES = [
  "Дикий %USERNAME% залетает на сервер! Всем сохранять спокойствие.",
  "На радаре новый участник: %USERNAME%. Делаем вид, что тут порядок.",
  "%USERNAME% только что ворвался(ась) в уютный хаос этого сервера.",
  "Сирены молчат, но это точно %USERNAME% присоединился(ась).",
  "Внимание всем постам: %USERNAME% пересек(ла) границу сервера.",
  "Ну всё, %USERNAME% здесь. Теперь будет громче.",
  "%USERNAME% подключился(ась). Кто-нибудь спрячьте мемы поважнее.",
  "Сервер приветствует %USERNAME%! Паниковать пока рано.",
  "Официально: %USERNAME% теперь с нами. Неофициально: держитесь.",
  "Из тумана появляется %USERNAME%. Чат, веди себя прилично."
] as const;

function buildServerAvatarUrl(serverId: string, avatarKey: string | null): string | null {
  if (!avatarKey) {
    return null;
  }
  return `/api/servers/${serverId}/avatar`;
}

function pickWelcomePhrase(displayName: string): string {
  const template = WELCOME_PHRASES[crypto.randomInt(0, WELCOME_PHRASES.length)]!;
  return template.replaceAll("%USERNAME%", displayName);
}

function generateInviteCode(): string {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";
  let code = "";
  for (let i = 0; i < 5; i += 1) {
    code += alphabet[crypto.randomInt(0, alphabet.length)];
  }
  return code;
}

function ensureServerExists(serverId: string) {
  const row = db
    .prepare(`SELECT id, owner_user_id, name, avatar_key, avatar_mime_type, created_at, updated_at FROM servers WHERE id = ?`)
    .get(serverId) as
    | {
        id: string;
        owner_user_id: string;
        name: string;
        avatar_key: string | null;
        avatar_mime_type: string | null;
        created_at: string;
        updated_at: string;
      }
    | undefined;
  if (!row) {
    throw new HttpError(404, "Server not found");
  }
  return row;
}

function getMembership(serverId: string, userId: string) {
  const row = db
    .prepare(
      `SELECT server_id, user_id, role, muted_until
       FROM server_members
       WHERE server_id = ? AND user_id = ?`
    )
    .get(serverId, userId) as
    | {
        server_id: string;
        user_id: string;
        role: ServerRole;
        muted_until: string | null;
      }
    | undefined;
  if (!row) {
    throw new HttpError(403, "Access denied to server");
  }
  return row;
}

function requireServerMembership(serverId: string, userId: string) {
  ensureServerExists(serverId);
  return getMembership(serverId, userId);
}

function requireServerAdmin(serverId: string, userId: string) {
  const membership = requireServerMembership(serverId, userId);
  if (membership.role !== "admin") {
    throw new HttpError(403, "Admin permissions required");
  }
  return membership;
}

function createServerChannel(serverId: string, name: string, type: ChannelType, position: number, input?: {
  createdByUserId?: string;
  isSystemLocked?: boolean;
}) {
  const now = nowIso();
  const id = generateId();
  db.prepare(
    `INSERT INTO server_channels (
      id, server_id, name, channel_type, position, is_system_locked, created_by_user_id, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    id,
    serverId,
    name.trim(),
    type,
    position,
    input?.isSystemLocked ? 1 : 0,
    input?.createdByUserId ?? null,
    now,
    now
  );
  return id;
}

function upsertVoiceState(input: {
  serverId: string;
  userId: string;
  channelId: string | null;
  micMuted?: boolean;
  deafened?: boolean;
  isSpeaking?: boolean;
}) {
  const existing = db
    .prepare(
      `SELECT mic_muted, deafened, is_speaking
       FROM server_voice_states
       WHERE server_id = ? AND user_id = ?`
    )
    .get(input.serverId, input.userId) as
    | { mic_muted: number; deafened: number; is_speaking: number }
    | undefined;

  const nextDeafened = input.deafened ?? Boolean(existing?.deafened);
  const nextMicMuted = nextDeafened
    ? true
    : input.micMuted ?? Boolean(existing?.mic_muted);
  const nextSpeaking = nextMicMuted || nextDeafened ? false : input.isSpeaking ?? false;

  db.prepare(
    `INSERT INTO server_voice_states (
      server_id, user_id, channel_id, mic_muted, deafened, is_speaking, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(server_id, user_id) DO UPDATE SET
      channel_id = excluded.channel_id,
      mic_muted = excluded.mic_muted,
      deafened = excluded.deafened,
      is_speaking = excluded.is_speaking,
      updated_at = excluded.updated_at`
  ).run(
    input.serverId,
    input.userId,
    input.channelId,
    nextMicMuted ? 1 : 0,
    nextDeafened ? 1 : 0,
    nextSpeaking ? 1 : 0,
    nowIso()
  );
}

function clearVoiceState(serverId: string, userId: string) {
  db.prepare(`DELETE FROM server_voice_states WHERE server_id = ? AND user_id = ?`).run(serverId, userId);
}

function createInvite(serverId: string, createdByUserId: string) {
  requireServerMembership(serverId, createdByUserId);
  const now = new Date();
  const expiresAtDate = new Date(now.getTime() + 24 * 60 * 60 * 1000);
  let code = "";
  for (let i = 0; i < 20; i += 1) {
    const candidate = generateInviteCode();
    const exists = db.prepare(`SELECT code FROM server_invites WHERE code = ?`).get(candidate);
    if (!exists) {
      code = candidate;
      break;
    }
  }
  if (!code) {
    throw new HttpError(500, "Failed to generate invite code");
  }

  db.prepare(
    `INSERT INTO server_invites (code, server_id, created_by_user_id, expires_at, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?)`
  ).run(code, serverId, createdByUserId, expiresAtDate.toISOString(), now.toISOString(), now.toISOString());

  return {
    code,
    expiresAt: expiresAtDate.toISOString(),
    inviteUrlPath: `/${code}`
  };
}

function getServerMemberUserIds(serverId: string): string[] {
  return (
    db
      .prepare(`SELECT user_id FROM server_members WHERE server_id = ?`)
      .all(serverId) as Array<{ user_id: string }>
  ).map((row) => row.user_id);
}

type Cursor = { createdAt: string; id: string };

function encodeCursor(cursor: Cursor): string {
  return Buffer.from(`${cursor.createdAt}|${cursor.id}`, "utf8").toString("base64url");
}

function decodeCursor(value: string): Cursor {
  let decoded = "";
  try {
    decoded = Buffer.from(value, "base64url").toString("utf8");
  } catch {
    throw new HttpError(422, "Invalid pagination cursor");
  }
  const separatorIndex = decoded.indexOf("|");
  if (separatorIndex <= 0 || separatorIndex === decoded.length - 1) {
    throw new HttpError(422, "Invalid pagination cursor");
  }
  const createdAt = decoded.slice(0, separatorIndex);
  const id = decoded.slice(separatorIndex + 1);
  if (!createdAt || !id || Number.isNaN(Date.parse(createdAt))) {
    throw new HttpError(422, "Invalid pagination cursor");
  }
  return { createdAt, id };
}

function getServerSenderTag(userId: string): string {
  const row = db.prepare(`SELECT tag FROM users WHERE id = ?`).get(userId) as { tag: string } | undefined;
  if (!row) {
    throw new HttpError(404, "User not found");
  }
  return row.tag;
}

function ensureTextChannelAccess(serverId: string, channelId: string, userId: string) {
  requireServerMembership(serverId, userId);
  const channel = db
    .prepare(
      `SELECT id, server_id, channel_type, is_system_locked, name
       FROM server_channels
       WHERE id = ? AND server_id = ?`
    )
    .get(channelId, serverId) as
    | { id: string; server_id: string; channel_type: ChannelType; is_system_locked: number; name: string }
    | undefined;
  if (!channel) {
    throw new HttpError(404, "Channel not found");
  }
  if (channel.channel_type !== "text") {
    throw new HttpError(400, "Channel is not text");
  }
  return channel;
}

function getServerMessageReactions(userId: string, messageIds: string[]) {
  if (messageIds.length === 0) {
    return new Map<string, Array<{ emoji: string; count: number; reactedByMe: boolean }>>();
  }
  const placeholders = messageIds.map(() => "?").join(", ");
  const rows = db
    .prepare(
      `SELECT r.message_id,
              r.emoji,
              COUNT(*) AS reaction_count,
              MAX(CASE WHEN r.user_id = ? THEN 1 ELSE 0 END) AS reacted_by_me
       FROM server_channel_message_reactions r
       WHERE r.message_id IN (${placeholders})
       GROUP BY r.message_id, r.emoji
       ORDER BY r.created_at ASC`
    )
    .all(userId, ...messageIds) as Array<{
    message_id: string;
    emoji: string;
    reaction_count: number;
    reacted_by_me: number;
  }>;

  const result = new Map<string, Array<{ emoji: string; count: number; reactedByMe: boolean }>>();
  for (const row of rows) {
    const bucket = result.get(row.message_id) ?? [];
    bucket.push({
      emoji: row.emoji,
      count: Number(row.reaction_count ?? 0),
      reactedByMe: Boolean(row.reacted_by_me)
    });
    result.set(row.message_id, bucket);
  }
  return result;
}

function getServerChannelMessagesForUser(
  serverId: string,
  channelId: string,
  userId: string,
  options?: {
    limit?: number;
    beforeCursor?: string;
  }
) {
  ensureTextChannelAccess(serverId, channelId, userId);
  const limit = Math.max(1, Math.min(100, Math.floor(options?.limit ?? 40)));
  const decodedCursor = options?.beforeCursor ? decodeCursor(options.beforeCursor) : null;

  let sql = `SELECT m.id,
                    m.server_id,
                    m.channel_id,
                    m.sender_id,
                    m.content,
                    m.message_type,
                    m.attachment_id,
                    m.media_duration_sec,
                    m.waveform_json,
                    m.client_group_id,
                    m.client_group_order,
                    m.created_at,
                    m.edited_at,
                    u.tag AS sender_tag,
                    a.original_name,
                    a.mime_type,
                    a.size_bytes
             FROM server_channel_messages m
             JOIN users u ON u.id = m.sender_id
             LEFT JOIN server_channel_attachments a ON a.id = m.attachment_id
             WHERE m.server_id = ? AND m.channel_id = ?`;
  const params: Array<string | number> = [serverId, channelId];
  if (decodedCursor) {
    sql += ` AND (m.created_at < ? OR (m.created_at = ? AND m.id < ?))`;
    params.push(decodedCursor.createdAt, decodedCursor.createdAt, decodedCursor.id);
  }
  sql += ` ORDER BY m.created_at DESC, m.id DESC LIMIT ?`;
  params.push(limit);

  const rows = db.prepare(sql).all(...params) as Array<{
    id: string;
    server_id: string;
    channel_id: string;
    sender_id: string;
    content: string;
    message_type: ServerTextMessageType;
    attachment_id: string | null;
    media_duration_sec: number | null;
    waveform_json: string | null;
    client_group_id: string | null;
    client_group_order: number | null;
    created_at: string;
    edited_at: string | null;
    sender_tag: string;
    original_name: string | null;
    mime_type: string | null;
    size_bytes: number | null;
  }>;

  const pageRows = [...rows].reverse();
  const reactionsByMessage = getServerMessageReactions(userId, pageRows.map((row) => row.id));

  const messages = pageRows.map((row) => {
    let waveform: number[] = [];
    if (row.waveform_json) {
      try {
        waveform = JSON.parse(row.waveform_json) as number[];
      } catch {
        waveform = [];
      }
    }

    const attachment =
      row.attachment_id && row.original_name && row.mime_type && row.size_bytes != null
        ? {
            id: row.attachment_id,
            name: row.original_name,
            mimeType: row.mime_type,
            sizeBytes: row.size_bytes,
            downloadUrl: `/api/servers/${serverId}/attachments/${row.attachment_id}/download`
          }
        : null;

    return {
      id: row.id,
      dmId: row.channel_id,
      senderId: row.sender_id,
      senderTag: row.sender_tag,
      content:
        row.message_type === "text" || row.message_type === "gif" ? decryptMessageContent(row.content) : "",
      isE2ee: false,
      e2eePayloadJson: null,
      createdAt: row.created_at,
      type: row.message_type as "text" | "gif" | "attachment" | "image" | "voice" | "video_note",
      attachment,
      isReadByRecipient: false,
      durationSec: row.media_duration_sec,
      waveform,
      editedAt: row.edited_at,
      replyTo: null,
      reactions: reactionsByMessage.get(row.id) ?? [],
      clientGroupId: row.client_group_id,
      clientGroupOrder: typeof row.client_group_order === "number" ? row.client_group_order : null
    };
  });

  if (pageRows.length === 0) {
    return {
      messages,
      hasMore: false,
      nextCursor: null
    };
  }

  const oldest = pageRows[0]!;
  const hasMoreRow = db
    .prepare(
      `SELECT EXISTS(
        SELECT 1
        FROM server_channel_messages
        WHERE server_id = ? AND channel_id = ?
          AND (created_at < ? OR (created_at = ? AND id < ?))
      ) AS has_more`
    )
    .get(serverId, channelId, oldest.created_at, oldest.created_at, oldest.id) as { has_more: number };

  const hasMore = Boolean(hasMoreRow.has_more);
  return {
    messages,
    hasMore,
    nextCursor: hasMore ? encodeCursor({ createdAt: oldest.created_at, id: oldest.id }) : null
  };
}

function sendServerChannelTextMessage(
  serverId: string,
  channelId: string,
  userId: string,
  input: {
    content: string;
    type: "text" | "gif";
    clientGroupId?: string;
    clientGroupOrder?: number;
  }
) {
  const channel = ensureTextChannelAccess(serverId, channelId, userId);
  if (channel.is_system_locked) {
    throw new HttpError(403, "В этот канал нельзя писать");
  }
  const membership = requireServerMembership(serverId, userId);
  if (membership.muted_until && new Date(membership.muted_until).getTime() > Date.now()) {
    throw new HttpError(403, "У тебя мут на сервере");
  }

  const id = generateId();
  const now = nowIso();
  const senderTag = getServerSenderTag(userId);
  const clientGroupOrder =
    typeof input.clientGroupOrder === "number" && Number.isFinite(input.clientGroupOrder)
      ? Math.floor(input.clientGroupOrder)
      : null;
  db.prepare(
    `INSERT INTO server_channel_messages (
      id, server_id, channel_id, sender_id, content, message_type, client_group_id, client_group_order, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    id,
    serverId,
    channelId,
    userId,
    encryptMessageContent(input.content),
    input.type,
    input.clientGroupId ?? null,
    clientGroupOrder,
    now
  );
  db.prepare(`UPDATE servers SET updated_at = ? WHERE id = ?`).run(now, serverId);

  return {
    message: {
      id,
      dmId: channelId,
      senderId: userId,
      senderTag,
      content: input.content,
      isE2ee: false,
      e2eePayloadJson: null,
      createdAt: now,
      type: input.type,
      attachment: null,
      isReadByRecipient: false,
      durationSec: null,
      waveform: [],
      editedAt: null,
      replyTo: null,
      reactions: [],
      clientGroupId: input.clientGroupId ?? null,
      clientGroupOrder
    }
  };
}

async function sendServerChannelAttachmentMessage(
  serverId: string,
  channelId: string,
  userId: string,
  file: Express.Multer.File,
  meta: {
    messageType: "attachment" | "image" | "voice" | "video_note";
    clientGroupId?: string;
    clientGroupOrder?: number;
    originalMimeType?: string;
    durationSec?: number;
    waveform?: number[];
  }
) {
  const channel = ensureTextChannelAccess(serverId, channelId, userId);
  if (channel.is_system_locked) {
    throw new HttpError(403, "В этот канал нельзя писать");
  }
  const membership = requireServerMembership(serverId, userId);
  if (membership.muted_until && new Date(membership.muted_until).getTime() > Date.now()) {
    throw new HttpError(403, "У тебя мут на сервере");
  }
  if (!file || !file.buffer || file.size <= 0) {
    throw new HttpError(400, "Attachment is required");
  }

  const maxBytesForType =
    meta.messageType === "voice"
      ? env.MAX_VOICE_ATTACHMENT_MB * 1024 * 1024
      : env.MAX_ATTACHMENT_MB * 1024 * 1024;
  if (file.size > maxBytesForType) {
    const maxMb = meta.messageType === "voice" ? env.MAX_VOICE_ATTACHMENT_MB : env.MAX_ATTACHMENT_MB;
    throw new HttpError(
      413,
      meta.messageType === "voice"
        ? `Голосовое сообщение слишком большое (максимум ${maxMb}MB)`
        : `Вложение слишком большое (максимум ${maxMb}MB)`
    );
  }

  const effectiveMimeType = meta.originalMimeType?.trim() || file.mimetype || "application/octet-stream";
  if (meta.messageType === "image" && !effectiveMimeType.startsWith("image/")) {
    throw new HttpError(400, "Image message requires image/* mime type");
  }

  const attachmentId = generateId();
  const safeName = sanitizeFilename(file.originalname);
  const storedName = `${attachmentId}-${safeName}`;
  const now = nowIso();
  const encryptedBuffer = encryptAttachmentBuffer(file.buffer);

  await objectStorage.putObject({
    key: storedName,
    body: encryptedBuffer,
    contentType: "application/octet-stream"
  });

  db.prepare(
    `INSERT INTO server_channel_attachments (
      id, server_id, channel_id, uploader_id, original_name, stored_name, mime_type, size_bytes, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    attachmentId,
    serverId,
    channelId,
    userId,
    file.originalname,
    storedName,
    effectiveMimeType,
    file.size,
    now
  );

  const messageId = generateId();
  db.prepare(
    `INSERT INTO server_channel_messages (
      id, server_id, channel_id, sender_id, content, message_type, attachment_id,
      client_group_id, client_group_order, media_duration_sec, waveform_json, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    messageId,
    serverId,
    channelId,
    userId,
    "",
    meta.messageType,
    attachmentId,
    meta.clientGroupId ?? null,
    Number.isFinite(meta.clientGroupOrder) ? Math.floor(meta.clientGroupOrder!) : null,
    meta.durationSec ?? null,
    meta.waveform ? JSON.stringify(meta.waveform) : null,
    now
  );
  db.prepare(`UPDATE servers SET updated_at = ? WHERE id = ?`).run(now, serverId);

  return {
    message: {
      id: messageId,
      dmId: channelId,
      senderId: userId,
      senderTag: getServerSenderTag(userId),
      content: "",
      isE2ee: false,
      e2eePayloadJson: null,
      createdAt: now,
      type: meta.messageType,
      attachment: {
        id: attachmentId,
        name: file.originalname,
        mimeType: effectiveMimeType,
        sizeBytes: file.size,
        downloadUrl: `/api/servers/${serverId}/attachments/${attachmentId}/download`
      },
      isReadByRecipient: false,
      durationSec: meta.durationSec ?? null,
      waveform: meta.waveform ?? [],
      editedAt: null,
      replyTo: null,
      reactions: [],
      clientGroupId: meta.clientGroupId ?? null,
      clientGroupOrder: Number.isFinite(meta.clientGroupOrder) ? Math.floor(meta.clientGroupOrder!) : null
    }
  };
}

function insertSystemWelcomeMessage(serverId: string, joinedUserId: string, content: string): void {
  const welcomeChannel = db
    .prepare(
      `SELECT id FROM server_channels
       WHERE server_id = ? AND channel_type = 'text' AND lower(name) = 'welcome'
       ORDER BY position ASC, created_at ASC
       LIMIT 1`
    )
    .get(serverId) as { id: string } | undefined;
  if (!welcomeChannel) {
    return;
  }
  db.prepare(
    `INSERT INTO server_channel_messages (
      id, server_id, channel_id, sender_id, content, message_type, created_at
    ) VALUES (?, ?, ?, ?, ?, 'text', ?)`
  ).run(generateId(), serverId, welcomeChannel.id, joinedUserId, encryptMessageContent(content), nowIso());
}

function toggleServerChannelReaction(
  serverId: string,
  channelId: string,
  userId: string,
  messageId: string,
  emoji: string
) {
  ensureTextChannelAccess(serverId, channelId, userId);
  const exists = db
    .prepare(
      `SELECT 1 AS has_reaction
       FROM server_channel_message_reactions
       WHERE message_id = ? AND user_id = ? AND emoji = ?`
    )
    .get(messageId, userId, emoji) as { has_reaction: number } | undefined;
  if (exists) {
    db.prepare(
      `DELETE FROM server_channel_message_reactions
       WHERE message_id = ? AND user_id = ? AND emoji = ?`
    ).run(messageId, userId, emoji);
  } else {
    db.prepare(
      `INSERT INTO server_channel_message_reactions (message_id, user_id, emoji, created_at)
       VALUES (?, ?, ?, ?)`
    ).run(messageId, userId, emoji, nowIso());
  }
  return {
    messageId,
    reactions: getServerMessageReactions(userId, [messageId]).get(messageId) ?? []
  };
}

function editServerChannelMessage(
  serverId: string,
  channelId: string,
  userId: string,
  messageId: string,
  content: string
) {
  ensureTextChannelAccess(serverId, channelId, userId);
  const row = db
    .prepare(
      `SELECT m.id, m.sender_id, m.created_at, m.message_type, u.tag AS sender_tag
       FROM server_channel_messages m
       JOIN users u ON u.id = m.sender_id
       WHERE m.id = ? AND m.server_id = ? AND m.channel_id = ?`
    )
    .get(messageId, serverId, channelId) as
    | { id: string; sender_id: string; created_at: string; message_type: ServerTextMessageType; sender_tag: string }
    | undefined;
  if (!row) {
    throw new HttpError(404, "Message not found");
  }
  if (row.sender_id !== userId) {
    throw new HttpError(403, "Можно редактировать только свои сообщения");
  }

  const editedAt = nowIso();
  db.prepare(`UPDATE server_channel_messages SET content = ?, edited_at = ? WHERE id = ?`).run(
    encryptMessageContent(content),
    editedAt,
    messageId
  );
  db.prepare(`UPDATE servers SET updated_at = ? WHERE id = ?`).run(editedAt, serverId);

  return {
    message: {
      id: row.id,
      dmId: channelId,
      senderId: row.sender_id,
      senderTag: row.sender_tag,
      content,
      isE2ee: false,
      e2eePayloadJson: null,
      createdAt: row.created_at,
      type: row.message_type,
      attachment: null,
      isReadByRecipient: false,
      durationSec: null,
      waveform: [],
      editedAt,
      replyTo: null,
      reactions: getServerMessageReactions(userId, [row.id]).get(row.id) ?? [],
      clientGroupId: null,
      clientGroupOrder: null
    }
  };
}

async function deleteServerChannelMessage(
  serverId: string,
  channelId: string,
  actorUserId: string,
  messageId: string
) {
  const membership = requireServerMembership(serverId, actorUserId);
  const row = db
    .prepare(
      `SELECT id, sender_id, attachment_id
       FROM server_channel_messages
       WHERE id = ? AND server_id = ? AND channel_id = ?`
    )
    .get(messageId, serverId, channelId) as
    | { id: string; sender_id: string; attachment_id: string | null }
    | undefined;
  if (!row) {
    throw new HttpError(404, "Message not found");
  }
  if (row.sender_id !== actorUserId && membership.role !== "admin") {
    throw new HttpError(403, "Недостаточно прав для удаления сообщения");
  }
  if (row.attachment_id) {
    const attachment = db
      .prepare(
        `SELECT id, stored_name
         FROM server_channel_attachments
         WHERE id = ?`
      )
      .get(row.attachment_id) as { id: string; stored_name: string } | undefined;
    if (attachment) {
      await objectStorage.deleteObject(attachment.stored_name);
      db.prepare(`DELETE FROM server_channel_attachments WHERE id = ?`).run(attachment.id);
    }
  }
  db.prepare(`DELETE FROM server_channel_messages WHERE id = ?`).run(messageId);
  db.prepare(`UPDATE servers SET updated_at = ? WHERE id = ?`).run(nowIso(), serverId);
  return { ok: true as const };
}

function mapServerSummaryRow(row: {
  id: string;
  name: string;
  avatar_key: string | null;
  owner_user_id: string;
  updated_at: string;
  member_count: number;
}) {
  return {
    id: row.id,
    name: row.name,
    avatarUrl: buildServerAvatarUrl(row.id, row.avatar_key),
    ownerUserId: row.owner_user_id,
    memberCount: Number(row.member_count ?? 0),
    updatedAt: row.updated_at
  };
}

function getServerDetailsForUser(serverId: string, userId: string) {
  const server = ensureServerExists(serverId);
  const myMembership = requireServerMembership(serverId, userId);

  const channels = db
    .prepare(
      `SELECT id, name, channel_type, position, is_system_locked, created_by_user_id, created_at
       FROM server_channels
       WHERE server_id = ?
       ORDER BY position ASC, created_at ASC`
    )
    .all(serverId) as Array<{
      id: string;
      name: string;
      channel_type: ChannelType;
      position: number;
      is_system_locked: number;
      created_by_user_id: string | null;
      created_at: string;
    }>;

  const members = db
    .prepare(
      `SELECT sm.user_id,
              sm.role,
              sm.muted_until,
              sm.joined_at,
              u.display_name,
              u.login,
              u.tag,
              u.last_seen_at,
              u.avatar_key,
              u.selected_avatar_frame_key
       FROM server_members sm
       JOIN users u ON u.id = sm.user_id
       WHERE sm.server_id = ?
       ORDER BY CASE WHEN sm.role = 'admin' THEN 0 ELSE 1 END, u.display_name COLLATE NOCASE ASC`
    )
    .all(serverId) as Array<{
      user_id: string;
      role: ServerRole;
      muted_until: string | null;
      joined_at: string;
      display_name: string;
      login: string;
      tag: string;
      last_seen_at: string | null;
      avatar_key: string | null;
      selected_avatar_frame_key: string | null;
    }>;

  const voiceStates = db
    .prepare(
      `SELECT user_id, channel_id, mic_muted, deafened, is_speaking, updated_at
       FROM server_voice_states
       WHERE server_id = ?`
    )
    .all(serverId) as Array<{
      user_id: string;
      channel_id: string | null;
      mic_muted: number;
      deafened: number;
      is_speaking: number;
      updated_at: string;
    }>;

  return {
    server: {
      id: server.id,
      name: server.name,
      avatarUrl: buildServerAvatarUrl(server.id, server.avatar_key),
      ownerUserId: server.owner_user_id,
      myRole: myMembership.role as ServerRole,
      createdAt: server.created_at,
      updatedAt: server.updated_at
    },
    channels: channels.map((channel) => ({
      id: channel.id,
      name: channel.name,
      type: channel.channel_type,
      position: channel.position,
      isSystemLocked: Boolean(channel.is_system_locked),
      createdByUserId: channel.created_by_user_id
    })),
    members: members.map((member) => ({
      userId: member.user_id,
      displayName: member.display_name,
      login: member.login,
      tag: member.tag,
      avatarUrl: member.avatar_key ? `/api/users/${member.user_id}/avatar` : null,
      avatarFrameKey:
        typeof member.selected_avatar_frame_key === "string" && member.selected_avatar_frame_key.trim()
          ? member.selected_avatar_frame_key.trim().toLowerCase()
          : null,
      role: member.role,
      isOnline: isOnline(member.last_seen_at),
      lastSeenAt: member.last_seen_at,
      mutedUntil: member.muted_until,
      joinedAt: member.joined_at
    })),
    voiceStates: voiceStates.map((state) => ({
      userId: state.user_id,
      channelId: state.channel_id,
      micMuted: Boolean(state.mic_muted),
      deafened: Boolean(state.deafened),
      isSpeaking: Boolean(state.is_speaking),
      updatedAt: state.updated_at
    }))
  };
}

async function maybeStoreServerAvatar(file?: Express.Multer.File | null) {
  if (!file) {
    return {
      avatarKey: null,
      avatarMimeType: null
    };
  }

  if (!file.mimetype.startsWith("image/")) {
    throw new HttpError(400, "Server avatar must be an image");
  }

  const extension = path.extname(sanitizeFilename(file.originalname)).replace(/^\./, "").toLowerCase() || "bin";
  const avatarKey = `servers/${generateId()}-avatar.${extension.slice(0, 10)}`;
  await objectStorage.putObject({
    key: avatarKey,
    body: file.buffer,
    contentType: file.mimetype || "application/octet-stream"
  });
  return {
    avatarKey,
    avatarMimeType: file.mimetype || "application/octet-stream"
  };
}

function ensureChannelBelongsToServer(serverId: string, channelId: string, expectedType?: ChannelType) {
  const row = db
    .prepare(
      `SELECT id, channel_type, is_system_locked
       FROM server_channels
       WHERE id = ? AND server_id = ?`
    )
    .get(channelId, serverId) as
    | { id: string; channel_type: ChannelType; is_system_locked: number }
    | undefined;
  if (!row) {
    throw new HttpError(404, "Channel not found");
  }
  if (expectedType && row.channel_type !== expectedType) {
    throw new HttpError(400, `Channel type must be ${expectedType}`);
  }
  return row;
}

function acceptInvite(code: string, userId: string) {
  const invite = db
    .prepare(
      `SELECT code, server_id, expires_at
       FROM server_invites
       WHERE code = ?`
    )
    .get(code) as
    | {
        code: string;
        server_id: string;
        expires_at: string;
      }
    | undefined;

  if (!invite) {
    throw new HttpError(404, "Invite not found");
  }

  const expiresAtMs = new Date(invite.expires_at).getTime();
  if (!Number.isFinite(expiresAtMs) || expiresAtMs < Date.now()) {
    throw new HttpError(410, "Invite expired");
  }

  ensureServerExists(invite.server_id);
  const existing = db
    .prepare(`SELECT role FROM server_members WHERE server_id = ? AND user_id = ?`)
    .get(invite.server_id, userId);
  if (!existing) {
    const now = nowIso();
    db.prepare(
      `INSERT INTO server_members (server_id, user_id, role, muted_until, joined_at, created_at, updated_at)
       VALUES (?, ?, 'member', NULL, ?, ?, ?)`
    ).run(invite.server_id, userId, now, now, now);
    // Seed welcome phrase for future text-channel integration (stored in audit for now).
    const userRow = db.prepare(`SELECT display_name FROM users WHERE id = ?`).get(userId) as { display_name: string };
    const welcomeText = pickWelcomePhrase(userRow.display_name);
    insertSystemWelcomeMessage(invite.server_id, userId, welcomeText);
    db.prepare(
      `INSERT INTO audit_logs (id, user_id, action, meta_json, created_at)
       VALUES (?, ?, ?, ?, ?)`
    ).run(
      generateId(),
      userId,
      "server.member.join",
      JSON.stringify({ serverId: invite.server_id, inviteCode: code, welcomeText }),
      now
    );
  }

  return invite.server_id;
}

export const serversRouter = Router();

serversRouter.get(
  "/",
  requireAuth,
  asyncHandler(async (req, res) => {
    const rows = db
      .prepare(
        `SELECT s.id,
                s.name,
                s.avatar_key,
                s.owner_user_id,
                s.updated_at,
                (SELECT COUNT(*) FROM server_members sm WHERE sm.server_id = s.id) AS member_count
         FROM servers s
         JOIN server_members me ON me.server_id = s.id
         WHERE me.user_id = ?
         ORDER BY s.updated_at DESC, s.created_at DESC`
      )
      .all(req.authUser!.userId) as Array<{
        id: string;
        name: string;
        avatar_key: string | null;
        owner_user_id: string;
        updated_at: string;
        member_count: number;
      }>;

    res.json({
      servers: rows.map(mapServerSummaryRow)
    });
  })
);

serversRouter.post(
  "/",
  requireAuth,
  avatarUpload.single("avatar"),
  asyncHandler(async (req, res) => {
    const parsed = createServerBodySchema.parse(req.body);
    const ownerId = req.authUser!.userId;
    const now = nowIso();
    const serverId = generateId();
    const avatar = await maybeStoreServerAvatar(req.file);

    const tx = db.transaction(() => {
      db.prepare(
        `INSERT INTO servers (id, owner_user_id, name, avatar_key, avatar_mime_type, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`
      ).run(serverId, ownerId, parsed.name, avatar.avatarKey, avatar.avatarMimeType, now, now);

      db.prepare(
        `INSERT INTO server_members (server_id, user_id, role, muted_until, joined_at, created_at, updated_at)
         VALUES (?, ?, 'admin', NULL, ?, ?, ?)`
      ).run(serverId, ownerId, now, now, now);

      createServerChannel(serverId, DEFAULT_WELCOME_CHANNEL_NAME, "text", 0, {
        createdByUserId: ownerId,
        isSystemLocked: true
      });
      createServerChannel(serverId, DEFAULT_TEXT_CHANNEL_NAMES[0], "text", 1, { createdByUserId: ownerId });
      createServerChannel(serverId, DEFAULT_TEXT_CHANNEL_NAMES[1], "text", 2, { createdByUserId: ownerId });
      createServerChannel(serverId, DEFAULT_VOICE_CHANNEL_NAME, "voice", 3, { createdByUserId: ownerId });
    });

    tx();

    const invite = createInvite(serverId, ownerId);
    publishServerUpdated({
      serverId,
      userIds: [ownerId],
      reason: "server.create",
      actorUserId: ownerId
    });
    res.status(201).json({
      createdServerId: serverId,
      invite,
      ...getServerDetailsForUser(serverId, ownerId)
    });
  })
);

serversRouter.get(
  "/:serverId",
  requireAuth,
  asyncHandler(async (req, res) => {
    const { serverId } = serverIdParamsSchema.parse(req.params);
    res.json(getServerDetailsForUser(serverId, req.authUser!.userId));
  })
);

serversRouter.post(
  "/:serverId/channels",
  requireAuth,
  asyncHandler(async (req, res) => {
    const { serverId } = serverIdParamsSchema.parse(req.params);
    requireServerMembership(serverId, req.authUser!.userId);
    const body = createChannelSchema.parse(req.body);
    const maxPosRow = db
      .prepare(`SELECT COALESCE(MAX(position), -1) AS max_position FROM server_channels WHERE server_id = ?`)
      .get(serverId) as { max_position: number };

    const channelId = createServerChannel(serverId, body.name, body.type, Number(maxPosRow.max_position ?? -1) + 1, {
      createdByUserId: req.authUser!.userId
    });
    db.prepare(`UPDATE servers SET updated_at = ? WHERE id = ?`).run(nowIso(), serverId);

    const channel = db
      .prepare(
        `SELECT id, name, channel_type, position, is_system_locked, created_by_user_id
         FROM server_channels WHERE id = ?`
      )
      .get(channelId) as {
        id: string;
        name: string;
        channel_type: ChannelType;
        position: number;
        is_system_locked: number;
        created_by_user_id: string | null;
      };

    res.status(201).json({
      channel: {
        id: channel.id,
        name: channel.name,
        type: channel.channel_type,
        position: channel.position,
        isSystemLocked: Boolean(channel.is_system_locked),
        createdByUserId: channel.created_by_user_id
      }
    });
    publishServerUpdated({
      serverId,
      userIds: getServerMemberUserIds(serverId),
      reason: "channel.create",
      actorUserId: req.authUser!.userId,
      channelId: channel.id
    });
  })
);

serversRouter.post(
  "/:serverId/invites",
  requireAuth,
  asyncHandler(async (req, res) => {
    const { serverId } = serverIdParamsSchema.parse(req.params);
    const invite = createInvite(serverId, req.authUser!.userId);
    res.status(201).json({ invite });
  })
);

serversRouter.get(
  "/:serverId/avatar",
  asyncHandler(async (req, res) => {
    const { serverId } = serverIdParamsSchema.parse(req.params);
    const row = db
      .prepare(`SELECT avatar_key, avatar_mime_type FROM servers WHERE id = ?`)
      .get(serverId) as
      | { avatar_key: string | null; avatar_mime_type: string | null }
      | undefined;

    if (!row?.avatar_key) {
      throw new HttpError(404, "Server avatar not found");
    }

    const fileBuffer = await objectStorage.getObject(row.avatar_key);
    if (!fileBuffer) {
      throw new HttpError(404, "Server avatar not found");
    }
    res.type(row.avatar_mime_type ?? "application/octet-stream");
    res.setHeader("Cache-Control", "public, max-age=60");
    res.send(fileBuffer);
  })
);

serversRouter.get(
  "/:serverId/attachments/:attachmentId/download",
  requireAuth,
  asyncHandler(async (req, res) => {
    const { serverId } = serverIdParamsSchema.parse(req.params);
    const { attachmentId } = z.object({ attachmentId: z.string().trim().min(8).max(128) }).parse(req.params);
    requireServerMembership(serverId, req.authUser!.userId);

    const attachment = db
      .prepare(
        `SELECT id, server_id, original_name, stored_name, mime_type
         FROM server_channel_attachments
         WHERE id = ? AND server_id = ?`
      )
      .get(attachmentId, serverId) as
      | { id: string; server_id: string; original_name: string; stored_name: string; mime_type: string }
      | undefined;

    if (!attachment) {
      throw new HttpError(404, "Attachment not found");
    }

    const encryptedBuffer = await objectStorage.getObject(attachment.stored_name);
    if (!encryptedBuffer) {
      throw new HttpError(404, "Attachment file missing on server");
    }

    let fileBuffer: Buffer;
    try {
      fileBuffer = decryptAttachmentBuffer(encryptedBuffer);
    } catch {
      throw new HttpError(500, "Attachment cannot be decrypted");
    }

    const encodedName = encodeURIComponent(attachment.original_name);
    res.type(attachment.mime_type);
    res.setHeader("Content-Disposition", `inline; filename*=UTF-8''${encodedName}`);
    res.setHeader("Cache-Control", "private, no-store");
    res.send(fileBuffer);
  })
);

serversRouter.get(
  "/:serverId/channels/:channelId/messages",
  requireAuth,
  asyncHandler(async (req, res) => {
    const { serverId, channelId } = channelParamsSchema.parse(req.params);
    const query = getServerChannelMessagesQuerySchema.parse(req.query);
    res.json(
      getServerChannelMessagesForUser(serverId, channelId, req.authUser!.userId, {
        limit: query.limit,
        beforeCursor: query.before
      })
    );
  })
);

serversRouter.post(
  "/:serverId/channels/:channelId/messages",
  requireAuth,
  asyncHandler(async (req, res) => {
    const { serverId, channelId } = channelParamsSchema.parse(req.params);
    const body = sendServerChannelMessageSchema.parse(req.body);
    const result = sendServerChannelTextMessage(serverId, channelId, req.authUser!.userId, {
      content: body.content,
      type: body.type,
      clientGroupId: body.clientGroupId,
      clientGroupOrder: body.clientGroupOrder
    });
    publishServerUpdated({
      serverId,
      userIds: getServerMemberUserIds(serverId),
      reason: "channel.message.send",
      actorUserId: req.authUser!.userId,
      channelId
    });
    res.status(201).json(result);
  })
);

serversRouter.post(
  "/:serverId/channels/:channelId/attachments",
  requireAuth,
  attachmentUpload.single("file"),
  asyncHandler(async (req, res) => {
    const { serverId, channelId } = channelParamsSchema.parse(req.params);
    if (!req.file) {
      throw new HttpError(400, "Attachment is required");
    }
    const meta = uploadServerAttachmentMetaSchema.parse(req.body);
    const result = await sendServerChannelAttachmentMessage(serverId, channelId, req.authUser!.userId, req.file, {
      messageType: meta.messageType,
      clientGroupId: meta.clientGroupId,
      clientGroupOrder: meta.clientGroupOrder,
      originalMimeType: meta.originalMimeType,
      durationSec: meta.durationSec,
      waveform: meta.waveform
    });
    publishServerUpdated({
      serverId,
      userIds: getServerMemberUserIds(serverId),
      reason: "channel.message.send",
      actorUserId: req.authUser!.userId,
      channelId
    });
    res.status(201).json(result);
  })
);

serversRouter.patch(
  "/:serverId/channels/:channelId/messages/:messageId",
  requireAuth,
  asyncHandler(async (req, res) => {
    const { serverId, channelId, messageId } = serverMessageParamsSchema.parse(req.params);
    const body = editServerChannelMessageSchema.parse(req.body);
    const result = editServerChannelMessage(serverId, channelId, req.authUser!.userId, messageId, body.content);
    publishServerUpdated({
      serverId,
      userIds: getServerMemberUserIds(serverId),
      reason: "channel.message.edit",
      actorUserId: req.authUser!.userId,
      channelId
    });
    res.json(result);
  })
);

serversRouter.delete(
  "/:serverId/channels/:channelId/messages/:messageId",
  requireAuth,
  asyncHandler(async (req, res) => {
    const { serverId, channelId, messageId } = serverMessageParamsSchema.parse(req.params);
    const result = await deleteServerChannelMessage(serverId, channelId, req.authUser!.userId, messageId);
    publishServerUpdated({
      serverId,
      userIds: getServerMemberUserIds(serverId),
      reason: "channel.message.delete",
      actorUserId: req.authUser!.userId,
      channelId
    });
    res.json(result);
  })
);

serversRouter.post(
  "/:serverId/channels/:channelId/messages/:messageId/reactions/toggle",
  requireAuth,
  asyncHandler(async (req, res) => {
    const { serverId, channelId, messageId } = serverMessageParamsSchema.parse(req.params);
    const body = toggleServerChannelReactionSchema.parse(req.body);
    const result = toggleServerChannelReaction(serverId, channelId, req.authUser!.userId, messageId, body.emoji);
    publishServerUpdated({
      serverId,
      userIds: getServerMemberUserIds(serverId),
      reason: "channel.message.reaction",
      actorUserId: req.authUser!.userId,
      channelId
    });
    res.json(result);
  })
);

serversRouter.post(
  "/:serverId/voice/join",
  requireAuth,
  asyncHandler(async (req, res) => {
    const { serverId } = serverIdParamsSchema.parse(req.params);
    requireServerMembership(serverId, req.authUser!.userId);
    const body = voiceJoinSchema.parse(req.body);
    ensureChannelBelongsToServer(serverId, body.channelId, "voice");

    upsertVoiceState({
      serverId,
      userId: req.authUser!.userId,
      channelId: body.channelId,
      isSpeaking: false
    });
    publishServerUpdated({
      serverId,
      userIds: getServerMemberUserIds(serverId),
      reason: "voice.join",
      actorUserId: req.authUser!.userId,
      channelId: body.channelId
    });
    res.json({ ok: true, voiceStates: getServerDetailsForUser(serverId, req.authUser!.userId).voiceStates });
  })
);

serversRouter.post(
  "/:serverId/voice/leave",
  requireAuth,
  asyncHandler(async (req, res) => {
    const { serverId } = serverIdParamsSchema.parse(req.params);
    requireServerMembership(serverId, req.authUser!.userId);
    clearVoiceState(serverId, req.authUser!.userId);
    publishServerUpdated({
      serverId,
      userIds: getServerMemberUserIds(serverId),
      reason: "voice.leave",
      actorUserId: req.authUser!.userId
    });
    res.json({ ok: true });
  })
);

serversRouter.post(
  "/:serverId/voice/state",
  requireAuth,
  asyncHandler(async (req, res) => {
    const { serverId } = serverIdParamsSchema.parse(req.params);
    requireServerMembership(serverId, req.authUser!.userId);
    const body = voiceStateSchema.parse(req.body);
    const existing = db
      .prepare(
        `SELECT channel_id FROM server_voice_states WHERE server_id = ? AND user_id = ?`
      )
      .get(serverId, req.authUser!.userId) as { channel_id: string | null } | undefined;
    if (!existing?.channel_id) {
      throw new HttpError(400, "Join a voice channel first");
    }

    upsertVoiceState({
      serverId,
      userId: req.authUser!.userId,
      channelId: existing.channel_id,
      micMuted: body.micMuted,
      deafened: body.deafened,
      isSpeaking: body.isSpeaking
    });
    publishServerUpdated({
      serverId,
      userIds: getServerMemberUserIds(serverId),
      reason: "voice.state",
      actorUserId: req.authUser!.userId,
      channelId: existing.channel_id ?? undefined
    });
    res.json({ ok: true });
  })
);

serversRouter.post(
  "/:serverId/members/:userId/kick",
  requireAuth,
  asyncHandler(async (req, res) => {
    const { serverId, userId } = memberParamsSchema.parse(req.params);
    requireServerAdmin(serverId, req.authUser!.userId);
    if (userId === req.authUser!.userId) {
      throw new HttpError(400, "Admin cannot kick themselves");
    }

    db.prepare(`DELETE FROM server_members WHERE server_id = ? AND user_id = ?`).run(serverId, userId);
    clearVoiceState(serverId, userId);
    publishServerUpdated({
      serverId,
      userIds: getServerMemberUserIds(serverId),
      reason: "member.kick",
      actorUserId: req.authUser!.userId,
      targetUserId: userId
    });
    res.json({ ok: true });
  })
);

serversRouter.post(
  "/:serverId/members/:userId/mute",
  requireAuth,
  asyncHandler(async (req, res) => {
    const { serverId, userId } = memberParamsSchema.parse(req.params);
    requireServerAdmin(serverId, req.authUser!.userId);
    const body = muteMemberSchema.parse(req.body);
    const until = new Date(Date.now() + body.minutes * 60 * 1000).toISOString();
    db.prepare(
      `UPDATE server_members
       SET muted_until = ?, updated_at = ?
       WHERE server_id = ? AND user_id = ?`
    ).run(until, nowIso(), serverId, userId);
    publishServerUpdated({
      serverId,
      userIds: getServerMemberUserIds(serverId),
      reason: "member.mute",
      actorUserId: req.authUser!.userId,
      targetUserId: userId
    });
    res.json({ ok: true, mutedUntil: until });
  })
);

serversRouter.post(
  "/:serverId/members/:userId/move",
  requireAuth,
  asyncHandler(async (req, res) => {
    const { serverId, userId } = memberParamsSchema.parse(req.params);
    requireServerAdmin(serverId, req.authUser!.userId);
    const body = moveMemberSchema.parse(req.body);
    ensureChannelBelongsToServer(serverId, body.channelId, "voice");
    requireServerMembership(serverId, userId);
    upsertVoiceState({
      serverId,
      userId,
      channelId: body.channelId,
      isSpeaking: false
    });
    publishServerUpdated({
      serverId,
      userIds: getServerMemberUserIds(serverId),
      reason: "member.move",
      actorUserId: req.authUser!.userId,
      targetUserId: userId,
      channelId: body.channelId
    });
    res.json({ ok: true });
  })
);

export const serverInvitesRouter = Router();

serverInvitesRouter.get(
  "/:code",
  asyncHandler(async (req, res) => {
    const { code } = inviteParamsSchema.parse(req.params);
    const row = db
      .prepare(
        `SELECT i.code,
                i.server_id,
                i.expires_at,
                s.name,
                s.avatar_key,
                (SELECT COUNT(*) FROM server_members sm WHERE sm.server_id = s.id) AS member_count
         FROM server_invites i
         JOIN servers s ON s.id = i.server_id
         WHERE i.code = ?`
      )
      .get(code) as
      | {
          code: string;
          server_id: string;
          expires_at: string;
          name: string;
          avatar_key: string | null;
          member_count: number;
        }
      | undefined;

    if (!row) {
      throw new HttpError(404, "Invite not found");
    }

    const expiresAtMs = new Date(row.expires_at).getTime();
    const expired = !Number.isFinite(expiresAtMs) || expiresAtMs < Date.now();

    res.json({
      invite: {
        code: row.code,
        serverId: row.server_id,
        serverName: row.name,
        serverAvatarUrl: buildServerAvatarUrl(row.server_id, row.avatar_key),
        memberCount: Number(row.member_count ?? 0),
        expiresAt: row.expires_at,
        expired
      }
    });
  })
);

serverInvitesRouter.post(
  "/:code/accept",
  requireAuth,
  asyncHandler(async (req, res) => {
    const { code } = inviteParamsSchema.parse(req.params);
    const serverId = acceptInvite(code, req.authUser!.userId);
    publishServerUpdated({
      serverId,
      userIds: getServerMemberUserIds(serverId),
      reason: "member.join",
      actorUserId: req.authUser!.userId,
      targetUserId: req.authUser!.userId
    });
    res.json({
      ok: true,
      serverId,
      details: getServerDetailsForUser(serverId, req.authUser!.userId)
    });
  })
);
