import { db } from "../../db/client";
import { env } from "../../config/env";
import { HttpError } from "../../shared/utils/http";
import { generateId } from "../../shared/utils/id";
import { isOnline } from "../../shared/utils/presence";
import { nowIso } from "../../shared/utils/time";
import {
  decryptAttachmentBuffer,
  decryptMessageContent,
  encryptAttachmentBuffer,
  encryptMessageContent
} from "../../shared/utils/crypto";
import { sanitizeFilename } from "../../storage/files";
import { objectStorage } from "../../storage/objectStorage";

type MessageType = "text" | "gif" | "attachment" | "image" | "voice" | "video_note";

type PeerRow = {
  id: string;
  login: string;
  tag: string;
  display_name: string;
  last_seen_at: string | null;
  avatar_key: string | null;
  avatar_frame_key: string | null;
  is_blocked_by_me: number;
  has_blocked_me: number;
};

type DmMembership = {
  id: string;
  user_a_id: string;
  user_b_id: string;
  peerId: string;
};

type AttachmentRow = {
  attachment_id: string | null;
  original_name: string | null;
  mime_type: string | null;
  size_bytes: number | null;
};

type ReplyPreview = {
  id: string;
  senderTag: string;
  content: string;
  type: MessageType;
  isE2ee?: boolean;
};

type MessageReaction = {
  emoji: string;
  count: number;
  reactedByMe: boolean;
};

type MessageCursor = {
  createdAt: string;
  id: string;
};

function sortPair(firstId: string, secondId: string): [string, string] {
  return firstId < secondId ? [firstId, secondId] : [secondId, firstId];
}

function toAttachment(row: AttachmentRow):
  | {
      id: string;
      name: string;
      mimeType: string;
      sizeBytes: number;
      downloadUrl: string;
    }
  | null {
  if (!row.attachment_id || !row.original_name || !row.mime_type || row.size_bytes == null) {
    return null;
  }

  return {
    id: row.attachment_id,
    name: row.original_name,
    mimeType: row.mime_type,
    sizeBytes: row.size_bytes,
    downloadUrl: `/api/dms/attachments/${row.attachment_id}/download`
  };
}

function decodeContent(value: string, messageType: MessageType, isE2ee = false): string {
  if (isE2ee && (messageType === "text" || messageType === "gif")) {
    return "";
  }

  if (
    messageType === "attachment" ||
    messageType === "image" ||
    messageType === "voice" ||
    messageType === "video_note"
  ) {
    return "";
  }

  return decryptMessageContent(value);
}

function getMessagePreviewContent(input: {
  type: MessageType;
  content: string;
  attachmentName: string | null;
  isE2ee?: boolean;
}): string {
  if (input.isE2ee && (input.type === "text" || input.type === "gif")) {
    return "[Сообщение]";
  }

  if (input.type === "attachment") {
    return `[Файл] ${input.attachmentName ?? "Вложение"}`;
  }
  if (input.type === "image") {
    return "[Изображение]";
  }
  if (input.type === "voice") {
    return "[Голосовое сообщение]";
  }
  if (input.type === "video_note") {
    return "[Видеосообщение]";
  }

  return decodeContent(input.content, input.type, input.isE2ee);
}

function encodeMessageCursor(cursor: MessageCursor): string {
  return Buffer.from(`${cursor.createdAt}|${cursor.id}`, "utf8").toString("base64url");
}

function decodeMessageCursor(value: string): MessageCursor {
  let decoded: string;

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

function getBlockState(userId: string, peerId: string): {
  isBlockedByMe: boolean;
  hasBlockedMe: boolean;
} {
  const row = db
    .prepare(
      `SELECT EXISTS(
          SELECT 1
          FROM blocked_users b
          WHERE b.blocker_id = ? AND b.blocked_id = ?
        ) AS is_blocked_by_me,
        EXISTS(
          SELECT 1
          FROM blocked_users b
          WHERE b.blocker_id = ? AND b.blocked_id = ?
        ) AS has_blocked_me`
    )
    .get(userId, peerId, peerId, userId) as {
    is_blocked_by_me: number;
    has_blocked_me: number;
  };

  return {
    isBlockedByMe: Boolean(row.is_blocked_by_me),
    hasBlockedMe: Boolean(row.has_blocked_me)
  };
}

function ensureNotBlocked(userId: string, peerId: string): void {
  const blockState = getBlockState(userId, peerId);
  if (blockState.isBlockedByMe || blockState.hasBlockedMe) {
    throw new HttpError(403, "Messaging is unavailable because this user is blocked");
  }
}

function syncDmUpdatedAt(dmId: string): void {
  const latestMessage = db
    .prepare(
      `SELECT created_at
       FROM messages
       WHERE dm_id = ?
       ORDER BY created_at DESC
       LIMIT 1`
    )
    .get(dmId) as { created_at: string } | undefined;

  const nextValue = latestMessage?.created_at ?? nowIso();
  db.prepare(`UPDATE dms SET updated_at = ? WHERE id = ?`).run(nextValue, dmId);
}

function requireDmMembership(dmId: string, userId: string): DmMembership {
  const dm = db
    .prepare(
      `SELECT id, user_a_id, user_b_id
       FROM dms
       WHERE id = ?`
    )
    .get(dmId) as
    | {
        id: string;
        user_a_id: string;
        user_b_id: string;
      }
    | undefined;

  if (!dm) {
    throw new HttpError(404, "DM not found");
  }

  if (dm.user_a_id !== userId && dm.user_b_id !== userId) {
    throw new HttpError(403, "No access to this DM");
  }

  return {
    ...dm,
    peerId: dm.user_a_id === userId ? dm.user_b_id : dm.user_a_id
  };
}

function getSenderTag(userId: string): string {
  const sender = db.prepare(`SELECT tag FROM users WHERE id = ?`).get(userId) as
    | { tag: string }
    | undefined;

  if (!sender) {
    throw new HttpError(404, "Sender not found");
  }

  return sender.tag;
}

function getReactionsByMessageIds(
  userId: string,
  messageIds: string[]
): Map<string, MessageReaction[]> {
  if (messageIds.length === 0) {
    return new Map();
  }

  const placeholders = messageIds.map(() => "?").join(", ");
  const rows = db
    .prepare(
      `SELECT mr.message_id,
              mr.emoji,
              COUNT(*) AS reaction_count,
              MAX(CASE WHEN mr.user_id = ? THEN 1 ELSE 0 END) AS reacted_by_me
       FROM message_reactions mr
       WHERE mr.message_id IN (${placeholders})
       GROUP BY mr.message_id, mr.emoji
       ORDER BY mr.created_at ASC`
    )
    .all(userId, ...messageIds) as Array<{
    message_id: string;
    emoji: string;
    reaction_count: number;
    reacted_by_me: number;
  }>;

  const result = new Map<string, MessageReaction[]>();
  for (const row of rows) {
    const reactions = result.get(row.message_id) ?? [];
    reactions.push({
      emoji: row.emoji,
      count: row.reaction_count,
      reactedByMe: Boolean(row.reacted_by_me)
    });
    result.set(row.message_id, reactions);
  }

  return result;
}

function resolveReplyPreview(dmId: string, replyToMessageId?: string): ReplyPreview | null {
  if (!replyToMessageId) {
    return null;
  }

  const row = db
    .prepare(
      `SELECT m.id,
              m.dm_id,
              m.sender_id,
              m.content,
              m.message_type,
              COALESCE(m.is_e2ee, 0) AS is_e2ee,
              u.tag AS sender_tag,
              a.original_name AS attachment_name
       FROM messages m
       JOIN users u ON u.id = m.sender_id
       LEFT JOIN attachments a ON a.id = m.attachment_id
       WHERE m.id = ?`
    )
    .get(replyToMessageId) as
    | {
        id: string;
        dm_id: string;
        sender_id: string;
        content: string;
        message_type: MessageType;
        is_e2ee: number;
        sender_tag: string;
        attachment_name: string | null;
      }
    | undefined;

  if (!row || row.dm_id !== dmId) {
    throw new HttpError(400, "Reply target message was not found in this DM");
  }

  return {
    id: row.id,
    senderTag: row.sender_tag,
    content: getMessagePreviewContent({
      type: row.message_type,
      content: row.content,
      attachmentName: row.attachment_name,
      isE2ee: Boolean(row.is_e2ee)
    }),
    type: row.message_type,
    isE2ee: Boolean(row.is_e2ee)
  };
}

export function openDm(userId: string, peerTag: string): {
  dm: {
    id: string;
    peer: {
      id: string;
      login: string;
      tag: string;
      displayName: string;
      avatarUrl: string | null;
      avatarFrameKey: string | null;
      isOnline: boolean;
      lastSeenAt: string | null;
      isBlockedByMe: boolean;
      hasBlockedMe: boolean;
    };
  };
} {
  const peer = db
    .prepare(
      `SELECT u.id,
              u.login,
              u.tag,
              u.display_name,
              u.last_seen_at,
              u.avatar_key,
              u.selected_avatar_frame_key AS avatar_frame_key,
              EXISTS(
                SELECT 1 FROM blocked_users b
                WHERE b.blocker_id = ? AND b.blocked_id = u.id
              ) AS is_blocked_by_me,
              EXISTS(
                SELECT 1 FROM blocked_users b
                WHERE b.blocker_id = u.id AND b.blocked_id = ?
              ) AS has_blocked_me
       FROM users u
       WHERE u.tag = ?`
    )
    .get(userId, userId, peerTag) as PeerRow | undefined;

  if (!peer) {
    throw new HttpError(404, "User with this tag was not found");
  }

  if (peer.id === userId) {
    throw new HttpError(400, "You cannot create a DM with yourself");
  }

  if (peer.is_blocked_by_me || peer.has_blocked_me) {
    throw new HttpError(403, "Cannot open DM while one of users is blocked");
  }

  const [userA, userB] = sortPair(userId, peer.id);
  const existingDm = db
    .prepare(
      `SELECT id
       FROM dms
       WHERE user_a_id = ? AND user_b_id = ?`
    )
    .get(userA, userB) as { id: string } | undefined;

  const dmId = existingDm?.id ?? generateId();

  if (!existingDm) {
    const now = nowIso();
    db.prepare(
      `INSERT INTO dms (id, user_a_id, user_b_id, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?)`
    ).run(dmId, userA, userB, now, now);
  }

  return {
    dm: {
      id: dmId,
      peer: {
        id: peer.id,
        login: peer.login,
        tag: peer.tag,
        displayName: peer.display_name,
        avatarUrl: peer.avatar_key ? `/api/users/${peer.id}/avatar` : null,
        avatarFrameKey: peer.avatar_frame_key ? peer.avatar_frame_key.toLowerCase() : null,
        isOnline: isOnline(peer.last_seen_at),
        lastSeenAt: peer.last_seen_at,
        isBlockedByMe: Boolean(peer.is_blocked_by_me),
        hasBlockedMe: Boolean(peer.has_blocked_me)
      }
    }
  };
}

export function listDms(userId: string): {
  dms: Array<{
    id: string;
    peer: {
      id: string;
      login: string;
      tag: string;
      displayName: string;
      avatarUrl: string | null;
      avatarFrameKey: string | null;
      isOnline: boolean;
      lastSeenAt: string | null;
      isBlockedByMe: boolean;
      hasBlockedMe: boolean;
    };
    lastMessage: {
      id: string;
      senderId: string;
      content: string;
      isE2ee: boolean;
      e2eePayloadJson: string | null;
      createdAt: string;
      type: MessageType;
      attachment: {
        id: string;
        name: string;
        mimeType: string;
        sizeBytes: number;
        downloadUrl: string;
      } | null;
      durationSec: number | null;
      waveform: number[];
    } | null;
    updatedAt: string;
    unreadCount: number;
  }>;
} {
  const rows = db
    .prepare(
      `SELECT d.id,
              d.updated_at,
              u.id AS peer_id,
              u.login AS peer_login,
              u.tag AS peer_tag,
              u.display_name AS peer_display_name,
              u.last_seen_at AS peer_last_seen_at,
              u.avatar_key AS peer_avatar_key,
              u.selected_avatar_frame_key AS peer_avatar_frame_key,
              EXISTS(
                SELECT 1 FROM blocked_users b
                WHERE b.blocker_id = ? AND b.blocked_id = u.id
              ) AS peer_blocked_by_me,
              EXISTS(
                SELECT 1 FROM blocked_users b
                WHERE b.blocker_id = u.id AND b.blocked_id = ?
              ) AS peer_has_blocked_me,
              (
                SELECT COUNT(1)
                FROM messages m2
                WHERE m2.dm_id = d.id
                  AND m2.sender_id != ?
                  AND NOT EXISTS (
                    SELECT 1
                    FROM message_reads mr2
                    WHERE mr2.message_id = m2.id
                      AND mr2.user_id = ?
                  )
              ) AS unread_count
       FROM dms d
       JOIN users u
         ON u.id = CASE WHEN d.user_a_id = ? THEN d.user_b_id ELSE d.user_a_id END
       WHERE d.user_a_id = ? OR d.user_b_id = ?
       ORDER BY d.updated_at DESC`
    )
    .all(userId, userId, userId, userId, userId, userId, userId) as Array<{
    id: string;
    updated_at: string;
    peer_id: string;
    peer_login: string;
    peer_tag: string;
    peer_display_name: string;
    peer_last_seen_at: string | null;
    peer_avatar_key: string | null;
    peer_avatar_frame_key: string | null;
    peer_blocked_by_me: number;
    peer_has_blocked_me: number;
    unread_count: number;
  }>;

  const dms = rows.map((row) => {
    const lastMessageRow = db
      .prepare(
        `SELECT m.id,
                m.sender_id,
                m.content,
                m.created_at,
                m.message_type,
                COALESCE(m.is_e2ee, 0) AS is_e2ee,
                m.e2ee_payload_json,
                m.media_duration_sec,
                m.waveform_json,
                a.id AS attachment_id,
                a.original_name,
                a.mime_type,
                a.size_bytes
         FROM messages m
         LEFT JOIN attachments a ON a.id = m.attachment_id
         WHERE m.dm_id = ?
         ORDER BY m.created_at DESC
         LIMIT 1`
      )
      .get(row.id) as
      | {
          id: string;
          sender_id: string;
          content: string;
          created_at: string;
          message_type: MessageType;
          is_e2ee: number;
          e2ee_payload_json: string | null;
          media_duration_sec: number | null;
          waveform_json: string | null;
          attachment_id: string | null;
          original_name: string | null;
          mime_type: string | null;
          size_bytes: number | null;
        }
      | undefined;

    const attachment = lastMessageRow ? toAttachment(lastMessageRow) : null;
    const previewContent = lastMessageRow
        ? getMessagePreviewContent({
          type: lastMessageRow.message_type,
          content: lastMessageRow.content,
          attachmentName: attachment?.name ?? lastMessageRow.original_name,
          isE2ee: Boolean(lastMessageRow.is_e2ee)
        })
      : "";

    let waveform: number[] = [];
    if (lastMessageRow?.waveform_json) {
      try {
        waveform = JSON.parse(lastMessageRow.waveform_json) as number[];
      } catch {
        waveform = [];
      }
    }

    return {
      id: row.id,
      peer: {
        id: row.peer_id,
        login: row.peer_login,
        tag: row.peer_tag,
        displayName: row.peer_display_name,
        avatarUrl: row.peer_avatar_key ? `/api/users/${row.peer_id}/avatar` : null,
        avatarFrameKey: row.peer_avatar_frame_key ? row.peer_avatar_frame_key.toLowerCase() : null,
        isOnline: isOnline(row.peer_last_seen_at),
        lastSeenAt: row.peer_last_seen_at,
        isBlockedByMe: Boolean(row.peer_blocked_by_me),
        hasBlockedMe: Boolean(row.peer_has_blocked_me)
      },
      lastMessage: lastMessageRow
        ? {
            id: lastMessageRow.id,
            senderId: lastMessageRow.sender_id,
            content: previewContent,
            isE2ee: Boolean(lastMessageRow.is_e2ee),
            e2eePayloadJson: lastMessageRow.e2ee_payload_json,
            createdAt: lastMessageRow.created_at,
            type: lastMessageRow.message_type,
            attachment,
            durationSec: lastMessageRow.media_duration_sec,
            waveform
          }
        : null,
      updatedAt: row.updated_at,
      unreadCount: row.unread_count
    };
  });

  return { dms };
}

export function getDmParticipantsForUser(
  userId: string,
  dmId: string
): {
  dmId: string;
  userAId: string;
  userBId: string;
  peerId: string;
} {
  const membership = requireDmMembership(dmId, userId);
  return {
    dmId: membership.id,
    userAId: membership.user_a_id,
    userBId: membership.user_b_id,
    peerId: membership.peerId
  };
}

export function getDmMessages(
  userId: string,
  dmId: string,
  options?: {
    limit?: number;
    beforeCursor?: string;
  }
): {
  messages: Array<{
    id: string;
    dmId: string;
    senderId: string;
    senderTag: string;
    content: string;
    isE2ee: boolean;
    e2eePayloadJson: string | null;
    createdAt: string;
    type: MessageType;
    attachment: {
      id: string;
      name: string;
      mimeType: string;
      sizeBytes: number;
      downloadUrl: string;
    } | null;
    isReadByRecipient: boolean;
    durationSec: number | null;
    waveform: number[];
    editedAt: string | null;
    replyTo: ReplyPreview | null;
    reactions: MessageReaction[];
    clientGroupId?: string | null;
    clientGroupOrder?: number | null;
  }>;
  hasMore: boolean;
  nextCursor: string | null;
  readStateChanged: boolean;
} {
  const limit = Math.max(1, Math.min(100, Math.floor(options?.limit ?? 40)));
  const beforeCursor = options?.beforeCursor;
  const membership = requireDmMembership(dmId, userId);
  const now = nowIso();
  const hadUnreadIncoming = db
    .prepare(
      `SELECT EXISTS(
          SELECT 1
          FROM messages m
          WHERE m.dm_id = ?
            AND m.sender_id != ?
            AND NOT EXISTS(
              SELECT 1
              FROM message_reads mr
              WHERE mr.message_id = m.id
                AND mr.user_id = ?
            )
        ) AS has_unread`
    )
    .get(dmId, userId, userId) as { has_unread: number };

  db.prepare(
    `INSERT OR IGNORE INTO message_reads (message_id, user_id, read_at)
     SELECT id, ?, ?
     FROM messages
     WHERE dm_id = ? AND sender_id != ?`
  ).run(userId, now, dmId, userId);

  const decodedCursor = beforeCursor ? decodeMessageCursor(beforeCursor) : null;
  let sql = `SELECT m.id,
                    m.dm_id,
                    m.sender_id,
                    m.content,
                    COALESCE(m.is_e2ee, 0) AS is_e2ee,
                    m.e2ee_payload_json,
                    m.created_at,
                    m.message_type,
                    m.media_duration_sec,
                    m.waveform_json,
                    m.edited_at,
                    m.reply_to_message_id,
                    m.client_group_id,
                    m.client_group_order,
                    u.tag AS sender_tag,
                    a.id AS attachment_id,
                    a.original_name,
                    a.mime_type,
                    a.size_bytes,
                    ru.tag AS reply_sender_tag,
                    rm.message_type AS reply_message_type,
                    COALESCE(rm.is_e2ee, 0) AS reply_is_e2ee,
                    rm.content AS reply_content,
                    ra.original_name AS reply_attachment_name,
                    mr.read_at AS recipient_read_at
             FROM messages m
             JOIN users u ON u.id = m.sender_id
             LEFT JOIN attachments a ON a.id = m.attachment_id
             LEFT JOIN messages rm ON rm.id = m.reply_to_message_id
             LEFT JOIN users ru ON ru.id = rm.sender_id
             LEFT JOIN attachments ra ON ra.id = rm.attachment_id
             LEFT JOIN message_reads mr
               ON mr.message_id = m.id AND mr.user_id = ?
             WHERE m.dm_id = ?`;
  const params: Array<string | number> = [membership.peerId, dmId];

  if (decodedCursor) {
    sql += ` AND (m.created_at < ? OR (m.created_at = ? AND m.id < ?))`;
    params.push(decodedCursor.createdAt, decodedCursor.createdAt, decodedCursor.id);
  }

  sql += ` ORDER BY m.created_at DESC, m.id DESC
           LIMIT ?`;
  params.push(limit);

  const rows = db.prepare(sql).all(...params) as Array<{
    id: string;
    dm_id: string;
    sender_id: string;
    sender_tag: string;
    content: string;
    is_e2ee: number;
    e2ee_payload_json: string | null;
    created_at: string;
    message_type: MessageType;
    media_duration_sec: number | null;
    waveform_json: string | null;
    edited_at: string | null;
    reply_to_message_id: string | null;
    client_group_id: string | null;
    client_group_order: number | null;
    attachment_id: string | null;
    original_name: string | null;
    mime_type: string | null;
    size_bytes: number | null;
    reply_sender_tag: string | null;
    reply_message_type: MessageType | null;
    reply_is_e2ee: number | null;
    reply_content: string | null;
    reply_attachment_name: string | null;
    recipient_read_at: string | null;
  }>;
  const pageRows = [...rows].reverse();

  const messageIds = pageRows.map((row) => row.id);
  const reactionsByMessageId = getReactionsByMessageIds(userId, messageIds);

  const messages = pageRows.map((row) => {
    const attachment = toAttachment(row);

    let waveform: number[] = [];
    if (row.waveform_json) {
      try {
        waveform = JSON.parse(row.waveform_json) as number[];
      } catch {
        waveform = [];
      }
    }

    const replyTo =
      row.reply_to_message_id && row.reply_message_type && row.reply_content != null
        ? {
            id: row.reply_to_message_id,
            senderTag: row.reply_sender_tag ?? "unknown",
            content: getMessagePreviewContent({
              type: row.reply_message_type,
              content: row.reply_content,
              attachmentName: row.reply_attachment_name,
              isE2ee: Boolean(row.reply_is_e2ee)
            }),
            type: row.reply_message_type,
            isE2ee: Boolean(row.reply_is_e2ee)
          }
        : null;

    return {
      id: row.id,
      dmId: row.dm_id,
      senderId: row.sender_id,
      senderTag: row.sender_tag,
      content: decodeContent(row.content, row.message_type, Boolean(row.is_e2ee)),
      isE2ee: Boolean(row.is_e2ee),
      e2eePayloadJson: row.e2ee_payload_json,
      createdAt: row.created_at,
      type: row.message_type,
      attachment,
      isReadByRecipient: row.sender_id === userId ? Boolean(row.recipient_read_at) : false,
      durationSec: row.media_duration_sec,
      waveform,
      editedAt: row.edited_at,
      replyTo,
      reactions: reactionsByMessageId.get(row.id) ?? [],
      clientGroupId: row.client_group_id,
      clientGroupOrder:
        typeof row.client_group_order === "number" ? row.client_group_order : null
    };
  });

  if (pageRows.length === 0) {
    return {
      messages,
      hasMore: false,
      nextCursor: null,
      readStateChanged: Boolean(hadUnreadIncoming.has_unread)
    };
  }

  const oldest = pageRows[0];
  const hasMoreRow = db
    .prepare(
      `SELECT EXISTS(
          SELECT 1
          FROM messages
          WHERE dm_id = ?
            AND (created_at < ? OR (created_at = ? AND id < ?))
        ) AS has_more`
    )
    .get(dmId, oldest.created_at, oldest.created_at, oldest.id) as { has_more: number };
  const hasMore = Boolean(hasMoreRow.has_more);

  return {
    messages,
    hasMore,
    nextCursor: hasMore
      ? encodeMessageCursor({ createdAt: oldest.created_at, id: oldest.id })
      : null,
    readStateChanged: Boolean(hadUnreadIncoming.has_unread)
  };
}

export function sendDmMessage(
  userId: string,
  dmId: string,
  input: {
    content: string;
    type: "text" | "gif";
    replyToMessageId?: string;
    e2eePayloadJson?: string;
    clientGroupId?: string;
    clientGroupOrder?: number;
  }
): {
  message: {
    id: string;
    dmId: string;
    senderId: string;
    senderTag: string;
    content: string;
    isE2ee: boolean;
    e2eePayloadJson: string | null;
    createdAt: string;
    type: "text" | "gif";
    attachment: null;
    isReadByRecipient: boolean;
    durationSec: null;
    waveform: [];
    editedAt: null;
    replyTo: ReplyPreview | null;
    reactions: [];
    clientGroupId?: string | null;
    clientGroupOrder?: number | null;
  };
} {
  const membership = requireDmMembership(dmId, userId);
  ensureNotBlocked(userId, membership.peerId);
  const senderTag = getSenderTag(userId);
  const replyTo = resolveReplyPreview(dmId, input.replyToMessageId);
  const isE2ee = typeof input.e2eePayloadJson === "string" && input.e2eePayloadJson.length > 0;

  const messageId = generateId();
  const now = nowIso();

  db.prepare(
    `INSERT INTO messages (
      id, dm_id, sender_id, content, created_at, message_type,
      attachment_id, media_duration_sec, waveform_json, edited_at, reply_to_message_id,
      is_e2ee, e2ee_payload_json, client_group_id, client_group_order
    )
     VALUES (?, ?, ?, ?, ?, ?, NULL, NULL, NULL, NULL, ?, ?, ?, ?, ?)`
  ).run(
    messageId,
    dmId,
    userId,
    isE2ee ? "" : encryptMessageContent(input.content),
    now,
    input.type,
    replyTo?.id ?? null
    ,
    isE2ee ? 1 : 0,
    input.e2eePayloadJson ?? null,
    input.clientGroupId ?? null,
    Number.isFinite(input.clientGroupOrder) ? Math.floor(input.clientGroupOrder!) : null
  );

  db.prepare(`UPDATE dms SET updated_at = ? WHERE id = ?`).run(now, dmId);

  return {
    message: {
      id: messageId,
      dmId,
      senderId: userId,
      senderTag,
      content: isE2ee ? "" : input.content,
      isE2ee,
      e2eePayloadJson: input.e2eePayloadJson ?? null,
      createdAt: now,
      type: input.type,
      attachment: null,
      isReadByRecipient: false,
      durationSec: null,
      waveform: [],
      editedAt: null,
      replyTo,
      reactions: [],
      clientGroupId: input.clientGroupId ?? null,
      clientGroupOrder:
        Number.isFinite(input.clientGroupOrder) ? Math.floor(input.clientGroupOrder!) : null
    }
  };
}

export async function sendDmAttachment(
  userId: string,
  dmId: string,
  file: Express.Multer.File,
  meta: {
    messageType: "attachment" | "image" | "voice" | "video_note";
    replyToMessageId?: string;
    isE2ee?: boolean;
    e2eePayloadJson?: string;
    clientGroupId?: string;
    clientGroupOrder?: number;
    originalMimeType?: string;
    durationSec?: number;
    waveform?: number[];
  }
): Promise<{
  message: {
    id: string;
    dmId: string;
    senderId: string;
    senderTag: string;
    content: string;
    isE2ee: boolean;
    e2eePayloadJson: string | null;
    createdAt: string;
    type: "attachment" | "image" | "voice" | "video_note";
    attachment: {
      id: string;
      name: string;
      mimeType: string;
      sizeBytes: number;
      downloadUrl: string;
    };
    isReadByRecipient: boolean;
    durationSec: number | null;
    waveform: number[];
    editedAt: null;
    replyTo: ReplyPreview | null;
    reactions: [];
    clientGroupId?: string | null;
    clientGroupOrder?: number | null;
  };
}> {
  const membership = requireDmMembership(dmId, userId);
  ensureNotBlocked(userId, membership.peerId);
  const senderTag = getSenderTag(userId);
  const replyTo = resolveReplyPreview(dmId, meta.replyToMessageId);

  if (!file || !file.buffer || file.size <= 0) {
    throw new HttpError(400, "Attachment is missing");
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

  const effectiveMimeType = (meta.originalMimeType?.trim() || file.mimetype || "application/octet-stream");
  const isE2ee = Boolean(meta.isE2ee && meta.e2eePayloadJson);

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
    `INSERT INTO attachments (id, dm_id, uploader_id, original_name, stored_name, mime_type, size_bytes, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    attachmentId,
    dmId,
    userId,
    file.originalname,
    storedName,
    effectiveMimeType,
    file.size,
    now
  );

  const messageId = generateId();

  db.prepare(
    `INSERT INTO messages (
      id, dm_id, sender_id, content, created_at, message_type,
      attachment_id, media_duration_sec, waveform_json, edited_at, reply_to_message_id,
      is_e2ee, e2ee_payload_json, client_group_id, client_group_order
    )
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?, ?, ?, ?, ?)`
  ).run(
    messageId,
    dmId,
    userId,
    "",
    now,
    meta.messageType,
    attachmentId,
    meta.durationSec ?? null,
    meta.waveform ? JSON.stringify(meta.waveform) : null,
    replyTo?.id ?? null,
    isE2ee ? 1 : 0,
    isE2ee ? meta.e2eePayloadJson! : null,
    meta.clientGroupId ?? null,
    Number.isFinite(meta.clientGroupOrder) ? Math.floor(meta.clientGroupOrder!) : null
  );

  db.prepare(`UPDATE dms SET updated_at = ? WHERE id = ?`).run(now, dmId);

  return {
    message: {
      id: messageId,
      dmId,
      senderId: userId,
      senderTag,
      content: "",
      isE2ee,
      e2eePayloadJson: isE2ee ? meta.e2eePayloadJson! : null,
      createdAt: now,
      type: meta.messageType,
      attachment: {
        id: attachmentId,
        name: file.originalname,
        mimeType: effectiveMimeType,
        sizeBytes: file.size,
        downloadUrl: `/api/dms/attachments/${attachmentId}/download`
      },
      isReadByRecipient: false,
      durationSec: meta.durationSec ?? null,
      waveform: meta.waveform ?? [],
      editedAt: null,
      replyTo,
      reactions: [],
      clientGroupId: meta.clientGroupId ?? null,
      clientGroupOrder:
        Number.isFinite(meta.clientGroupOrder) ? Math.floor(meta.clientGroupOrder!) : null
    }
  };
}

export function editDmMessage(
  userId: string,
  dmId: string,
  messageId: string,
  content: string
): {
  message: {
    id: string;
    dmId: string;
    senderId: string;
    senderTag: string;
    content: string;
    createdAt: string;
    type: "text" | "gif";
    attachment: null;
    isReadByRecipient: boolean;
    durationSec: null;
    waveform: [];
    editedAt: string;
    replyTo: ReplyPreview | null;
    reactions: MessageReaction[];
    clientGroupId?: string | null;
    clientGroupOrder?: number | null;
  };
} {
  requireDmMembership(dmId, userId);

  const row = db
    .prepare(
      `SELECT id,
              sender_id,
              message_type,
              created_at,
              COALESCE(is_e2ee, 0) AS is_e2ee,
              client_group_id,
              client_group_order
       FROM messages
       WHERE id = ? AND dm_id = ?`
    )
    .get(messageId, dmId) as
    | {
        id: string;
        sender_id: string;
        message_type: MessageType;
        created_at: string;
        is_e2ee: number;
        client_group_id: string | null;
        client_group_order: number | null;
      }
    | undefined;

  if (!row) {
    throw new HttpError(404, "Message not found");
  }
  if (row.sender_id !== userId) {
    throw new HttpError(403, "You can edit only your own messages");
  }
  if (row.message_type !== "text" && row.message_type !== "gif") {
    throw new HttpError(400, "Only text/GIF messages can be edited");
  }
  if (row.is_e2ee) {
    throw new HttpError(400, "Это сообщение нельзя редактировать в текущей версии");
  }

  const senderTag = getSenderTag(userId);
  const editedAt = nowIso();
  db.prepare(
    `UPDATE messages
     SET content = ?, edited_at = ?
     WHERE id = ?`
  ).run(encryptMessageContent(content), editedAt, messageId);
  syncDmUpdatedAt(dmId);

  return {
    message: {
      id: row.id,
      dmId,
      senderId: userId,
      senderTag,
      content,
      createdAt: row.created_at,
      type: row.message_type,
      attachment: null,
      isReadByRecipient: false,
      durationSec: null,
      waveform: [],
      editedAt,
      replyTo: null,
      reactions: getReactionsByMessageIds(userId, [row.id]).get(row.id) ?? [],
      clientGroupId: row.client_group_id,
      clientGroupOrder:
        typeof row.client_group_order === "number" ? row.client_group_order : null
    }
  };
}

export function searchDmMessages(
  userId: string,
  dmId: string,
  query: string,
  options?: {
    limit?: number;
    beforeCursor?: string;
  }
): {
  messages: Array<{
    id: string;
    dmId: string;
    senderId: string;
    senderTag: string;
    content: string;
    createdAt: string;
    type: "text" | "gif";
    editedAt: string | null;
  }>;
  hasMore: boolean;
  nextCursor: string | null;
} {
  requireDmMembership(dmId, userId);
  const normalizedQuery = query.trim().toLowerCase();
  const normalizedLimit = Math.max(1, Math.min(100, Math.floor(options?.limit ?? 20)));
  const scanBatchLimit = Math.max(80, normalizedLimit * 4);
  let scanCursor = options?.beforeCursor ? decodeMessageCursor(options.beforeCursor) : null;

  if (!normalizedQuery) {
    return {
      messages: [],
      hasMore: false,
      nextCursor: null
    };
  }

  const matches: Array<{
    id: string;
    dmId: string;
    senderId: string;
    senderTag: string;
    content: string;
    createdAt: string;
    type: "text" | "gif";
    editedAt: string | null;
  }> = [];
  let hasMore = false;
  let nextCursor: string | null = null;

  while (matches.length < normalizedLimit) {
    let sql = `SELECT m.id,
                      m.dm_id,
                      m.sender_id,
                      m.content,
                      m.created_at,
                      m.message_type,
                      m.edited_at,
                      u.tag AS sender_tag
               FROM messages m
               JOIN users u ON u.id = m.sender_id
               WHERE m.dm_id = ?
                 AND (m.message_type = 'text' OR m.message_type = 'gif')
                 AND COALESCE(m.is_e2ee, 0) = 0`;
    const params: Array<string | number> = [dmId];

    if (scanCursor) {
      sql += ` AND (m.created_at < ? OR (m.created_at = ? AND m.id < ?))`;
      params.push(scanCursor.createdAt, scanCursor.createdAt, scanCursor.id);
    }

    sql += ` ORDER BY m.created_at DESC, m.id DESC
             LIMIT ?`;
    params.push(scanBatchLimit);

    const rows = db.prepare(sql).all(...params) as Array<{
      id: string;
      dm_id: string;
      sender_id: string;
      content: string;
      created_at: string;
      message_type: "text" | "gif";
      edited_at: string | null;
      sender_tag: string;
    }>;

    if (rows.length === 0) {
      hasMore = false;
      nextCursor = null;
      break;
    }

    for (const row of rows) {
      const decodedContent = decodeContent(row.content, row.message_type);
      if (!decodedContent.toLowerCase().includes(normalizedQuery)) {
        continue;
      }

      matches.push({
        id: row.id,
        dmId: row.dm_id,
        senderId: row.sender_id,
        senderTag: row.sender_tag,
        content: decodedContent,
        createdAt: row.created_at,
        type: row.message_type,
        editedAt: row.edited_at
      });

      if (matches.length >= normalizedLimit) {
        break;
      }
    }

    const oldestRow = rows[rows.length - 1];
    const hasMoreRow = db
      .prepare(
        `SELECT EXISTS(
            SELECT 1
            FROM messages
            WHERE dm_id = ?
              AND (message_type = 'text' OR message_type = 'gif')
              AND COALESCE(is_e2ee, 0) = 0
              AND (created_at < ? OR (created_at = ? AND id < ?))
          ) AS has_more`
      )
      .get(
        dmId,
        oldestRow.created_at,
        oldestRow.created_at,
        oldestRow.id
      ) as { has_more: number };

    hasMore = Boolean(hasMoreRow.has_more);
    nextCursor = hasMore
      ? encodeMessageCursor({
          createdAt: oldestRow.created_at,
          id: oldestRow.id
        })
      : null;

    if (!hasMore || matches.length >= normalizedLimit) {
      break;
    }

    scanCursor = {
      createdAt: oldestRow.created_at,
      id: oldestRow.id
    };
  }

  return {
    messages: matches,
    hasMore,
    nextCursor
  };
}

export function toggleDmMessageReaction(
  userId: string,
  dmId: string,
  messageId: string,
  emoji: string
): {
  messageId: string;
  reactions: MessageReaction[];
} {
  requireDmMembership(dmId, userId);

  const messageRow = db
    .prepare(
      `SELECT id
       FROM messages
       WHERE id = ? AND dm_id = ?`
    )
    .get(messageId, dmId) as { id: string } | undefined;

  if (!messageRow) {
    throw new HttpError(404, "Message not found");
  }

  const existing = db
    .prepare(
      `SELECT 1 AS has_reaction
       FROM message_reactions
       WHERE message_id = ? AND user_id = ? AND emoji = ?`
    )
    .get(messageId, userId, emoji) as { has_reaction: number } | undefined;

  if (existing) {
    db.prepare(
      `DELETE FROM message_reactions
       WHERE message_id = ? AND user_id = ? AND emoji = ?`
    ).run(messageId, userId, emoji);
  } else {
    db.prepare(
      `INSERT INTO message_reactions (message_id, user_id, emoji, created_at)
       VALUES (?, ?, ?, ?)`
    ).run(messageId, userId, emoji, nowIso());
  }

  return {
    messageId,
    reactions: getReactionsByMessageIds(userId, [messageId]).get(messageId) ?? []
  };
}

export async function getAttachmentDownload(userId: string, attachmentId: string): Promise<{
  fileBuffer: Buffer;
  downloadName: string;
  mimeType: string;
}> {
  const row = db
    .prepare(
      `SELECT a.id,
              a.dm_id,
              a.original_name,
              a.stored_name,
              a.mime_type,
              d.user_a_id,
              d.user_b_id
       FROM attachments a
       JOIN dms d ON d.id = a.dm_id
       WHERE a.id = ?`
    )
    .get(attachmentId) as
    | {
        id: string;
        dm_id: string;
        original_name: string;
        stored_name: string;
        mime_type: string;
        user_a_id: string;
        user_b_id: string;
      }
    | undefined;

  if (!row) {
    throw new HttpError(404, "Attachment not found");
  }

  if (row.user_a_id !== userId && row.user_b_id !== userId) {
    throw new HttpError(403, "No access to this attachment");
  }

  const encryptedBuffer = await objectStorage.getObject(row.stored_name);
  if (!encryptedBuffer) {
    throw new HttpError(404, "Attachment file missing on server");
  }
  let fileBuffer: Buffer;

  try {
    fileBuffer = decryptAttachmentBuffer(encryptedBuffer);
  } catch {
    throw new HttpError(500, "Attachment cannot be decrypted");
  }

  return {
    fileBuffer,
    downloadName: row.original_name,
    mimeType: row.mime_type
  };
}

export async function deleteDmMessage(
  userId: string,
  dmId: string,
  messageId: string
): Promise<{ ok: true }> {
  requireDmMembership(dmId, userId);

  const message = db
    .prepare(
      `SELECT id, sender_id, attachment_id
       FROM messages
       WHERE id = ? AND dm_id = ?`
    )
    .get(messageId, dmId) as
    | {
        id: string;
        sender_id: string;
        attachment_id: string | null;
      }
    | undefined;

  if (!message) {
    throw new HttpError(404, "Message not found");
  }

  if (message.sender_id !== userId) {
    throw new HttpError(403, "You can delete only your own messages");
  }

  if (message.attachment_id) {
    const attachment = db
      .prepare(
        `SELECT id, stored_name
         FROM attachments
         WHERE id = ?`
      )
      .get(message.attachment_id) as
      | {
          id: string;
          stored_name: string;
        }
      | undefined;

    if (attachment) {
      await objectStorage.deleteObject(attachment.stored_name);

      db.prepare(`DELETE FROM attachments WHERE id = ?`).run(attachment.id);
    }
  }

  db.prepare(`DELETE FROM messages WHERE id = ?`).run(message.id);
  syncDmUpdatedAt(dmId);

  return { ok: true };
}

export async function deleteDmConversation(userId: string, dmId: string): Promise<{ ok: true }> {
  requireDmMembership(dmId, userId);

  const attachments = db
    .prepare(
      `SELECT stored_name
       FROM attachments
       WHERE dm_id = ?`
    )
    .all(dmId) as Array<{ stored_name: string }>;

  await Promise.all(attachments.map((attachment) => objectStorage.deleteObject(attachment.stored_name)));

  db.prepare(`DELETE FROM dms WHERE id = ?`).run(dmId);

  return { ok: true };
}
