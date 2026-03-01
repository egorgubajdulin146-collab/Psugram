import crypto from "node:crypto";
import { Router } from "express";
import { z } from "zod";
import { db } from "../../db/client";
import { requireAuth } from "../../shared/middleware/auth";
import { appendAuditLog } from "../../shared/utils/audit";
import { asyncHandler, HttpError } from "../../shared/utils/http";
import { nowIso } from "../../shared/utils/time";

const upsertDeviceKeySchema = z.object({
  algorithm: z.enum(["P-256"]),
  publicKeyJwk: z.record(z.unknown()),
  deviceLabel: z.string().trim().min(1).max(80).optional()
});

const userIdParamsSchema = z.object({
  userId: z.string().trim().min(8).max(128)
});

const deviceIdParamsSchema = z.object({
  deviceId: z.string().trim().min(8).max(128)
});

function computeFingerprint(publicKeyJwkJson: string): string {
  return crypto.createHash("sha256").update(publicKeyJwkJson, "utf8").digest("hex");
}

function getDeviceKeyByUserId(userId: string): {
  algorithm: string;
  publicKeyJwk: Record<string, unknown>;
  fingerprint: string;
  updatedAt: string;
} | null {
  const row = db
    .prepare(
      `SELECT algorithm, public_key_jwk_json, fingerprint, updated_at
       FROM user_e2ee_keys
       WHERE user_id = ?`
    )
    .get(userId) as
    | {
        algorithm: string;
        public_key_jwk_json: string;
        fingerprint: string;
        updated_at: string;
      }
    | undefined;

  if (!row) {
    return null;
  }

  let publicKeyJwk: Record<string, unknown>;
  try {
    publicKeyJwk = JSON.parse(row.public_key_jwk_json) as Record<string, unknown>;
  } catch {
    throw new HttpError(500, "Stored E2EE public key is corrupted");
  }

  return {
    algorithm: row.algorithm,
    publicKeyJwk,
    fingerprint: row.fingerprint,
    updatedAt: row.updated_at
  };
}

function getDeviceRowsByUserId(userId: string): Array<{
  deviceId: string;
  userId: string;
  deviceLabel: string | null;
  algorithm: string;
  publicKeyJwk: Record<string, unknown>;
  fingerprint: string;
  updatedAt: string;
  lastSeenAt: string;
}> {
  const rows = db
    .prepare(
      `SELECT device_id, user_id, device_label, algorithm, public_key_jwk_json, fingerprint, updated_at, last_seen_at
       FROM user_e2ee_devices
       WHERE user_id = ?
       ORDER BY updated_at DESC, device_id DESC`
    )
    .all(userId) as Array<{
    device_id: string;
    user_id: string;
    device_label: string | null;
    algorithm: string;
    public_key_jwk_json: string;
    fingerprint: string;
    updated_at: string;
    last_seen_at: string;
  }>;

  const devices = rows.map((row) => {
    let publicKeyJwk: Record<string, unknown>;
    try {
      publicKeyJwk = JSON.parse(row.public_key_jwk_json) as Record<string, unknown>;
    } catch {
      throw new HttpError(500, "Stored E2EE device public key is corrupted");
    }

    return {
      deviceId: row.device_id,
      userId: row.user_id,
      deviceLabel: row.device_label,
      algorithm: row.algorithm,
      publicKeyJwk,
      fingerprint: row.fingerprint,
      updatedAt: row.updated_at,
      lastSeenAt: row.last_seen_at
    };
  });

  if (devices.length > 0) {
    return devices;
  }

  const legacy = getDeviceKeyByUserId(userId);
  if (!legacy) {
    return [];
  }

  return [
    {
      deviceId: `legacy-${userId.slice(0, 24)}`,
      userId,
      deviceLabel: "Legacy key",
      algorithm: legacy.algorithm,
      publicKeyJwk: legacy.publicKeyJwk,
      fingerprint: legacy.fingerprint,
      updatedAt: legacy.updatedAt,
      lastSeenAt: legacy.updatedAt
    }
  ];
}

export const e2eeRouter = Router();
e2eeRouter.use(requireAuth);

e2eeRouter.put(
  "/device-key",
  asyncHandler(async (req, res) => {
    const parsed = upsertDeviceKeySchema.parse(req.body);
    const now = nowIso();
    const publicKeyJwkJson = JSON.stringify(parsed.publicKeyJwk);
    const fingerprint = computeFingerprint(publicKeyJwkJson);

    db.prepare(
      `INSERT INTO user_e2ee_keys (user_id, algorithm, public_key_jwk_json, fingerprint, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?)
       ON CONFLICT(user_id) DO UPDATE SET
         algorithm = excluded.algorithm,
         public_key_jwk_json = excluded.public_key_jwk_json,
         fingerprint = excluded.fingerprint,
         updated_at = excluded.updated_at`
    ).run(req.authUser!.userId, parsed.algorithm, publicKeyJwkJson, fingerprint, now, now);

    appendAuditLog("e2ee.device_key.upsert", {
      userId: req.authUser!.userId,
      meta: { algorithm: parsed.algorithm, fingerprint }
    });

    res.json({
      deviceKey: {
        algorithm: parsed.algorithm,
        publicKeyJwk: parsed.publicKeyJwk,
        fingerprint,
        updatedAt: now
      }
    });
  })
);

e2eeRouter.put(
  "/devices/:deviceId/key",
  asyncHandler(async (req, res) => {
    const { deviceId } = deviceIdParamsSchema.parse(req.params);
    const parsed = upsertDeviceKeySchema.parse(req.body);
    const now = nowIso();
    const publicKeyJwkJson = JSON.stringify(parsed.publicKeyJwk);
    const fingerprint = computeFingerprint(publicKeyJwkJson);

    db.prepare(
      `INSERT INTO user_e2ee_devices (
        device_id, user_id, device_label, algorithm, public_key_jwk_json, fingerprint, created_at, updated_at, last_seen_at
      )
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(device_id) DO UPDATE SET
         user_id = excluded.user_id,
         device_label = excluded.device_label,
         algorithm = excluded.algorithm,
         public_key_jwk_json = excluded.public_key_jwk_json,
         fingerprint = excluded.fingerprint,
         updated_at = excluded.updated_at,
         last_seen_at = excluded.last_seen_at`
    ).run(
      deviceId,
      req.authUser!.userId,
      parsed.deviceLabel ?? null,
      parsed.algorithm,
      publicKeyJwkJson,
      fingerprint,
      now,
      now,
      now
    );

    appendAuditLog("e2ee.device.upsert", {
      userId: req.authUser!.userId,
      meta: { deviceId, algorithm: parsed.algorithm, fingerprint }
    });

    res.json({
      deviceKey: {
        deviceId,
        userId: req.authUser!.userId,
        deviceLabel: parsed.deviceLabel ?? null,
        algorithm: parsed.algorithm,
        publicKeyJwk: parsed.publicKeyJwk,
        fingerprint,
        updatedAt: now,
        lastSeenAt: now
      }
    });
  })
);

e2eeRouter.get(
  "/device-key",
  asyncHandler(async (req, res) => {
    const deviceKey = getDeviceKeyByUserId(req.authUser!.userId);
    res.json({ deviceKey });
  })
);

e2eeRouter.get(
  "/devices",
  asyncHandler(async (req, res) => {
    const devices = getDeviceRowsByUserId(req.authUser!.userId);
    res.json({ devices });
  })
);

e2eeRouter.get(
  "/users/:userId/device-key",
  asyncHandler(async (req, res) => {
    const { userId } = userIdParamsSchema.parse(req.params);
    const userExists = db.prepare(`SELECT id FROM users WHERE id = ?`).get(userId) as
      | { id: string }
      | undefined;
    if (!userExists) {
      throw new HttpError(404, "User not found");
    }

    const deviceKey = getDeviceKeyByUserId(userId);
    res.json({ deviceKey });
  })
);

e2eeRouter.get(
  "/users/:userId/devices",
  asyncHandler(async (req, res) => {
    const { userId } = userIdParamsSchema.parse(req.params);
    const userExists = db.prepare(`SELECT id FROM users WHERE id = ?`).get(userId) as
      | { id: string }
      | undefined;
    if (!userExists) {
      throw new HttpError(404, "User not found");
    }

    const devices = getDeviceRowsByUserId(userId);
    res.json({ devices });
  })
);
