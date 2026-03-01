import { Router } from "express";
import { z } from "zod";
import { db } from "../../db/client";
import { requireAuth } from "../../shared/middleware/auth";
import { publishUsersUpdated } from "../../shared/realtime/wsHub";
import { appendAuditLog } from "../../shared/utils/audit";
import { asyncHandler, HttpError } from "../../shared/utils/http";
import { isOnline } from "../../shared/utils/presence";
import { nowIso } from "../../shared/utils/time";
import { objectStorage } from "../../storage/objectStorage";

const searchSchema = z.object({
  q: z.string().trim().min(1).max(64)
});

const userIdParamsSchema = z.object({
  userId: z.string().trim().min(8).max(128)
});

function ensureUserExists(userId: string): void {
  const row = db.prepare("SELECT id FROM users WHERE id = ?").get(userId) as
    | { id: string }
    | undefined;

  if (!row) {
    throw new HttpError(404, "User not found");
  }
}

export const usersRouter = Router();

usersRouter.get(
  "/search",
  requireAuth,
  asyncHandler(async (req, res) => {
    const { q } = searchSchema.parse(req.query);
    const normalized = q.toLowerCase();
    const isTag = /^[a-z0-9_]{3,20}#\d{5}$/.test(normalized);

    const rows = isTag
      ? (db
          .prepare(
            `SELECT u.id,
                    u.login,
                    u.tag,
                    u.display_name,
                    u.last_seen_at,
                    u.avatar_key,
                    u.selected_avatar_frame_key AS avatar_frame_key,
                    EXISTS(
                      SELECT 1
                      FROM blocked_users b
                      WHERE b.blocker_id = ? AND b.blocked_id = u.id
                    ) AS is_blocked_by_me,
                    EXISTS(
                      SELECT 1
                      FROM blocked_users b
                      WHERE b.blocker_id = u.id AND b.blocked_id = ?
                    ) AS has_blocked_me
             FROM users u
             WHERE u.tag = ? AND u.id != ?
             LIMIT 1`
          )
          .all(req.authUser!.userId, req.authUser!.userId, normalized, req.authUser!.userId) as Array<{
            id: string;
            login: string;
            tag: string;
            display_name: string;
            last_seen_at: string | null;
            avatar_key: string | null;
            avatar_frame_key: string | null;
            is_blocked_by_me: number;
            has_blocked_me: number;
          }>)
      : (db
          .prepare(
            `SELECT u.id,
                    u.login,
                    u.tag,
                    u.display_name,
                    u.last_seen_at,
                    u.avatar_key,
                    u.selected_avatar_frame_key AS avatar_frame_key,
                    EXISTS(
                      SELECT 1
                      FROM blocked_users b
                      WHERE b.blocker_id = ? AND b.blocked_id = u.id
                    ) AS is_blocked_by_me,
                    EXISTS(
                      SELECT 1
                      FROM blocked_users b
                      WHERE b.blocker_id = u.id AND b.blocked_id = ?
                    ) AS has_blocked_me
             FROM users u
             WHERE u.login LIKE ? AND u.id != ?
             ORDER BY u.login ASC
             LIMIT 15`
          )
          .all(
            req.authUser!.userId,
            req.authUser!.userId,
            `${normalized}%`,
            req.authUser!.userId
          ) as Array<{
            id: string;
            login: string;
            tag: string;
            display_name: string;
            last_seen_at: string | null;
            avatar_key: string | null;
            avatar_frame_key: string | null;
            is_blocked_by_me: number;
            has_blocked_me: number;
          }>);

    const users = rows.map((row) => ({
      id: row.id,
      login: row.login,
      tag: row.tag,
      displayName: row.display_name,
      avatarUrl: row.avatar_key ? `/api/users/${row.id}/avatar` : null,
      avatarFrameKey: row.avatar_frame_key ? row.avatar_frame_key.toLowerCase() : null,
      isOnline: isOnline(row.last_seen_at),
      lastSeenAt: row.last_seen_at,
      isBlockedByMe: Boolean(row.is_blocked_by_me),
      hasBlockedMe: Boolean(row.has_blocked_me)
    }));

    res.json({ users });
  })
);

usersRouter.get(
  "/:userId/profile",
  requireAuth,
  asyncHandler(async (req, res) => {
    const { userId } = userIdParamsSchema.parse(req.params);

    const row = db
      .prepare(
        `SELECT u.id,
                u.login,
                u.tag,
                u.display_name,
                u.created_at,
                u.last_seen_at,
                u.avatar_key,
                u.banner_key,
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
         WHERE u.id = ?`
      )
      .get(req.authUser!.userId, req.authUser!.userId, userId) as
      | {
          id: string;
          login: string;
          tag: string;
          display_name: string;
          created_at: string;
          last_seen_at: string | null;
          avatar_key: string | null;
          banner_key: string | null;
          avatar_frame_key: string | null;
          is_blocked_by_me: number;
          has_blocked_me: number;
        }
      | undefined;

    if (!row) {
      throw new HttpError(404, "User not found");
    }

    res.json({
      user: {
        id: row.id,
        login: row.login,
        tag: row.tag,
        displayName: row.display_name,
        createdAt: row.created_at,
        lastSeenAt: row.last_seen_at,
        isOnline: isOnline(row.last_seen_at),
        avatarUrl: row.avatar_key ? `/api/users/${row.id}/avatar` : null,
        bannerUrl: row.banner_key ? `/api/users/${row.id}/banner` : null,
        avatarFrameKey: row.avatar_frame_key ? row.avatar_frame_key.toLowerCase() : null,
        isBlockedByMe: Boolean(row.is_blocked_by_me),
        hasBlockedMe: Boolean(row.has_blocked_me)
      }
    });
  })
);

usersRouter.get(
  "/:userId/avatar",
  asyncHandler(async (req, res) => {
    const { userId } = userIdParamsSchema.parse(req.params);
    const row = db
      .prepare(
        `SELECT avatar_key, avatar_mime_type
         FROM users
         WHERE id = ?`
      )
      .get(userId) as
      | {
          avatar_key: string | null;
          avatar_mime_type: string | null;
        }
      | undefined;

    if (!row || !row.avatar_key) {
      throw new HttpError(404, "Avatar not found");
    }

    const fileBuffer = await objectStorage.getObject(row.avatar_key);
    if (!fileBuffer) {
      throw new HttpError(404, "Avatar not found");
    }

    res.type(row.avatar_mime_type ?? "application/octet-stream");
    res.setHeader("Cache-Control", "public, max-age=60");
    res.send(fileBuffer);
  })
);

usersRouter.get(
  "/:userId/banner",
  asyncHandler(async (req, res) => {
    const { userId } = userIdParamsSchema.parse(req.params);
    const row = db
      .prepare(
        `SELECT banner_key, banner_mime_type
         FROM users
         WHERE id = ?`
      )
      .get(userId) as
      | {
          banner_key: string | null;
          banner_mime_type: string | null;
        }
      | undefined;

    if (!row || !row.banner_key) {
      throw new HttpError(404, "Banner not found");
    }

    const fileBuffer = await objectStorage.getObject(row.banner_key);
    if (!fileBuffer) {
      throw new HttpError(404, "Banner not found");
    }

    res.type(row.banner_mime_type ?? "application/octet-stream");
    res.setHeader("Cache-Control", "public, max-age=60");
    res.send(fileBuffer);
  })
);

usersRouter.post(
  "/:userId/block",
  requireAuth,
  asyncHandler(async (req, res) => {
    const { userId } = userIdParamsSchema.parse(req.params);
    if (userId === req.authUser!.userId) {
      throw new HttpError(400, "You cannot block yourself");
    }

    ensureUserExists(userId);

    db.prepare(
      `INSERT OR IGNORE INTO blocked_users (blocker_id, blocked_id, created_at)
       VALUES (?, ?, ?)`
    ).run(req.authUser!.userId, userId, nowIso());
    appendAuditLog("users.block", {
      userId: req.authUser!.userId,
      meta: { targetUserId: userId }
    });
    publishUsersUpdated({
      userIds: [req.authUser!.userId, userId],
      reason: "block",
      actorUserId: req.authUser!.userId,
      targetUserId: userId
    });

    res.json({ ok: true });
  })
);

usersRouter.delete(
  "/:userId/block",
  requireAuth,
  asyncHandler(async (req, res) => {
    const { userId } = userIdParamsSchema.parse(req.params);

    db.prepare(
      `DELETE FROM blocked_users
       WHERE blocker_id = ? AND blocked_id = ?`
    ).run(req.authUser!.userId, userId);
    appendAuditLog("users.unblock", {
      userId: req.authUser!.userId,
      meta: { targetUserId: userId }
    });
    publishUsersUpdated({
      userIds: [req.authUser!.userId, userId],
      reason: "unblock",
      actorUserId: req.authUser!.userId,
      targetUserId: userId
    });

    res.json({ ok: true });
  })
);
