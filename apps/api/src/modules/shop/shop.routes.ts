import { Router } from "express";
import { z } from "zod";
import { db } from "../../db/client";
import { getUserById } from "../auth/auth.service";
import { requireAuth } from "../../shared/middleware/auth";
import { appendAuditLog } from "../../shared/utils/audit";
import { asyncHandler, HttpError } from "../../shared/utils/http";
import { publishUsersUpdated } from "../../shared/realtime/wsHub";
import { nowIso } from "../../shared/utils/time";
import { getAvatarFrameCatalog, isKnownAvatarFrameKey } from "./shop.catalog";

type ShopUserRow = {
  id: string;
  coins_balance: number | null;
  owned_avatar_frames_json: string | null;
  selected_avatar_frame_key: string | null;
};

const frameKeyParamsSchema = z.object({
  frameKey: z.string().trim().min(1).max(80)
});

const selectAvatarFrameSchema = z.object({
  frameKey: z
    .string()
    .trim()
    .min(1)
    .max(80)
    .nullable()
});

function normalizeAvatarFrameKey(value: string | null | undefined): string | null {
  if (typeof value !== "string") {
    return null;
  }

  const normalized = value.trim().toLowerCase();
  return normalized || null;
}

function sanitizeOwnedAvatarFrameKeys(raw: string | null): string[] {
  if (!raw) {
    return [];
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return [];
  }

  if (!Array.isArray(parsed)) {
    return [];
  }

  const knownKeys = new Set(getAvatarFrameCatalog().map((item) => item.key));
  const result: string[] = [];
  for (const value of parsed) {
    if (typeof value !== "string") {
      continue;
    }
    const normalized = value.trim().toLowerCase();
    if (!normalized || !knownKeys.has(normalized) || result.includes(normalized)) {
      continue;
    }
    result.push(normalized);
  }

  return result;
}

function getShopUserRow(userId: string): ShopUserRow {
  const row = db
    .prepare(
      `SELECT id, coins_balance, owned_avatar_frames_json, selected_avatar_frame_key
       FROM users
       WHERE id = ?`
    )
    .get(userId) as ShopUserRow | undefined;

  if (!row) {
    throw new HttpError(404, "User not found");
  }

  return row;
}

function buildShopState(userId: string) {
  const row = getShopUserRow(userId);
  const ownedAvatarFrameKeys = sanitizeOwnedAvatarFrameKeys(row.owned_avatar_frames_json);
  const selectedAvatarFrameKey = normalizeAvatarFrameKey(row.selected_avatar_frame_key);
  const selectedValid =
    selectedAvatarFrameKey && ownedAvatarFrameKeys.includes(selectedAvatarFrameKey)
      ? selectedAvatarFrameKey
      : null;

  return {
    coinsBalance: Math.max(0, Number(row.coins_balance ?? 0)),
    ownedAvatarFrameKeys,
    selectedAvatarFrameKey: selectedValid,
    items: getAvatarFrameCatalog()
  };
}

function purchaseAvatarFrameForUser(userId: string, frameKeyInput: string) {
  const frameKey = normalizeAvatarFrameKey(frameKeyInput);
  if (!frameKey || !isKnownAvatarFrameKey(frameKey)) {
    throw new HttpError(404, "Frame not found");
  }

  const tx = db.transaction(() => {
    const row = getShopUserRow(userId);
    const owned = sanitizeOwnedAvatarFrameKeys(row.owned_avatar_frames_json);
    if (owned.includes(frameKey)) {
      throw new HttpError(409, "Frame already purchased");
    }

    const priceCoins = 500;
    const coinsBalance = Math.max(0, Number(row.coins_balance ?? 0));
    if (coinsBalance < priceCoins) {
      throw new HttpError(400, "Недостаточно коинов");
    }

    owned.push(frameKey);

    db.prepare(
      `UPDATE users
       SET coins_balance = ?, owned_avatar_frames_json = ?, updated_at = ?
       WHERE id = ?`
    ).run(coinsBalance - priceCoins, JSON.stringify(owned), nowIso(), userId);
  });

  tx();

  return {
    shop: buildShopState(userId),
    user: getUserById(userId)
  };
}

function selectAvatarFrameForUser(userId: string, frameKeyInput: string | null) {
  const frameKey = normalizeAvatarFrameKey(frameKeyInput);
  if (frameKey && !isKnownAvatarFrameKey(frameKey)) {
    throw new HttpError(404, "Frame not found");
  }

  const tx = db.transaction(() => {
    const row = getShopUserRow(userId);
    const owned = sanitizeOwnedAvatarFrameKeys(row.owned_avatar_frames_json);
    if (frameKey && !owned.includes(frameKey)) {
      throw new HttpError(400, "Frame is not in your inventory");
    }

    db.prepare(
      `UPDATE users
       SET selected_avatar_frame_key = ?, updated_at = ?
       WHERE id = ?`
    ).run(frameKey, nowIso(), userId);
  });

  tx();

  publishUsersUpdated({
    userIds: [userId],
    reason: "avatar-frame.select",
    actorUserId: userId,
    targetUserId: userId
  });

  return {
    shop: buildShopState(userId),
    user: getUserById(userId)
  };
}

export const shopRouter = Router();

shopRouter.get(
  "/avatar-frames",
  requireAuth,
  asyncHandler(async (req, res) => {
    res.json({
      shop: buildShopState(req.authUser!.userId)
    });
  })
);

shopRouter.post(
  "/avatar-frames/:frameKey/purchase",
  requireAuth,
  asyncHandler(async (req, res) => {
    const { frameKey } = frameKeyParamsSchema.parse(req.params);
    const result = purchaseAvatarFrameForUser(req.authUser!.userId, frameKey);
    appendAuditLog("shop.avatar_frame.purchase", {
      userId: req.authUser!.userId,
      meta: { frameKey: frameKey.toLowerCase(), priceCoins: 500 }
    });
    res.json(result);
  })
);

shopRouter.put(
  "/avatar-frames/selected",
  requireAuth,
  asyncHandler(async (req, res) => {
    const { frameKey } = selectAvatarFrameSchema.parse(req.body);
    const result = selectAvatarFrameForUser(req.authUser!.userId, frameKey);
    appendAuditLog("shop.avatar_frame.select", {
      userId: req.authUser!.userId,
      meta: { frameKey }
    });
    res.json(result);
  })
);

