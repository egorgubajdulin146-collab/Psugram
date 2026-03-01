import bcrypt from "bcryptjs";
import path from "node:path";
import jwt from "jsonwebtoken";
import type { Secret, SignOptions } from "jsonwebtoken";
import { db } from "../../db/client";
import { env } from "../../config/env";
import { generateId, generateTagSuffix } from "../../shared/utils/id";
import { nowIso } from "../../shared/utils/time";
import { HttpError } from "../../shared/utils/http";
import { AuthTokenPayload } from "../../shared/types/auth";
import { withPasswordPepper } from "../../shared/utils/crypto";
import { sanitizeFilename } from "../../storage/files";
import { objectStorage } from "../../storage/objectStorage";

export type UserRecord = {
  id: string;
  login: string;
  tag: string;
  displayName: string;
  createdAt: string;
  lastSeenAt?: string | null;
  avatarUrl: string | null;
  bannerUrl: string | null;
  coinsBalance: number;
  avatarFrameKey: string | null;
};

type DbUserRow = {
  id: string;
  login: string;
  tag: string;
  display_name: string;
  password_hash: string;
  created_at: string;
  last_seen_at?: string | null;
  avatar_key?: string | null;
  banner_key?: string | null;
  coins_balance?: number | null;
  selected_avatar_frame_key?: string | null;
};

const AVATAR_MIME_TO_EXTENSION: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/jpg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/gif": "gif",
  "image/avif": "avif"
};
const MAX_AVATAR_BYTES = 5 * 1024 * 1024;
const MAX_BANNER_BYTES = 8 * 1024 * 1024;

function buildAvatarUrl(userId: string, avatarKey?: string | null): string | null {
  if (!avatarKey) {
    return null;
  }

  return `/api/users/${userId}/avatar`;
}

function buildBannerUrl(userId: string, bannerKey?: string | null): string | null {
  if (!bannerKey) {
    return null;
  }

  return `/api/users/${userId}/banner`;
}

function signToken(payload: AuthTokenPayload): string {
  const options: SignOptions = {
    expiresIn: env.JWT_EXPIRES_IN as SignOptions["expiresIn"]
  };

  return jwt.sign(payload, env.JWT_SECRET as Secret, options);
}

function mapUser(
  row: Pick<
    DbUserRow,
    "id" | "login" | "tag" | "display_name" | "created_at" | "last_seen_at" | "avatar_key"
    | "banner_key" | "coins_balance" | "selected_avatar_frame_key"
  >
): UserRecord {
  return {
    id: row.id,
    login: row.login,
    tag: row.tag,
    displayName: row.display_name,
    createdAt: row.created_at,
    lastSeenAt: row.last_seen_at ?? null,
    avatarUrl: buildAvatarUrl(row.id, row.avatar_key ?? null),
    bannerUrl: buildBannerUrl(row.id, row.banner_key ?? null),
    coinsBalance: Math.max(0, Number(row.coins_balance ?? 0)),
    avatarFrameKey:
      typeof row.selected_avatar_frame_key === "string" && row.selected_avatar_frame_key.trim()
        ? row.selected_avatar_frame_key.trim().toLowerCase()
        : null
  };
}

function getAvatarExtension(file: Express.Multer.File): string {
  const byMime = AVATAR_MIME_TO_EXTENSION[file.mimetype.toLowerCase()];
  if (byMime) {
    return byMime;
  }

  const safeName = sanitizeFilename(file.originalname);
  const ext = path.extname(safeName).replace(/^\./, "").toLowerCase();
  if (ext) {
    return ext.slice(0, 10);
  }

  return "bin";
}

function buildUniqueTag(login: string): { tag: string; suffix: string } {
  let attempts = 0;

  while (attempts < 50) {
    const suffix = generateTagSuffix();
    const tag = `${login}#${suffix}`;
    const existingTag = db.prepare("SELECT id FROM users WHERE tag = ?").get(tag);

    if (!existingTag) {
      return { tag, suffix };
    }

    attempts += 1;
  }

  throw new HttpError(500, "Failed to generate unique tag");
}

function normalizePhone(phone: string): string {
  const trimmed = phone.trim();
  const hasPlus = trimmed.startsWith("+");
  const digits = trimmed.replace(/\D/g, "");

  if (digits.length < 10 || digits.length > 15) {
    throw new HttpError(422, "Phone must contain 10-15 digits");
  }

  return hasPlus ? `+${digits}` : digits;
}

async function verifyPasswordAgainstHash(
  password: string,
  passwordHash: string
): Promise<{
  valid: boolean;
  needsRehash: boolean;
}> {
  let valid = await bcrypt.compare(withPasswordPepper(password), passwordHash);

  if (valid) {
    return {
      valid: true,
      needsRehash: false
    };
  }

  valid = await bcrypt.compare(password, passwordHash);
  return {
    valid,
    needsRehash: valid
  };
}

export async function registerUser(input: {
  phone: string;
  password: string;
  displayName?: string;
}): Promise<{ token: string; user: UserRecord }> {
  const login = normalizePhone(input.phone);
  const existingUser = db.prepare("SELECT id FROM users WHERE login = ?").get(login);

  if (existingUser) {
    throw new HttpError(409, "Phone already in use");
  }

  const tagBase = `psu${login.replace(/\D/g, "").slice(-6)}`;
  const { tag, suffix } = buildUniqueTag(tagBase);
  const id = generateId();
  const now = nowIso();
  const passwordHash = await bcrypt.hash(withPasswordPepper(input.password), 10);
  const displayName = input.displayName?.trim() || `Студент PSU ${login.replace(/\D/g, "").slice(-4)}`;

  db.prepare(
    `INSERT INTO users (id, login, tag_suffix, tag, display_name, password_hash, created_at, updated_at, last_seen_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(id, login, suffix, tag, displayName, passwordHash, now, now, now);

  const user: UserRecord = {
    id,
    login,
    tag,
    displayName,
    createdAt: now,
    lastSeenAt: now,
    avatarUrl: null,
    bannerUrl: null,
    coinsBalance: 10000,
    avatarFrameKey: null
  };

  const token = signToken({ userId: user.id, login: user.login, tag: user.tag });

  return { token, user };
}

export async function loginUser(input: {
  phone: string;
  password: string;
}): Promise<{ token: string; user: UserRecord }> {
  const login = normalizePhone(input.phone);

  const userRow = db
    .prepare(
      `SELECT id, login, tag, display_name, password_hash, created_at
              , last_seen_at, avatar_key, banner_key, coins_balance, selected_avatar_frame_key
       FROM users
       WHERE login = ?`
    )
    .get(login) as DbUserRow | undefined;

  if (!userRow) {
    throw new HttpError(401, "Invalid phone or password");
  }

  const passwordCheck = await verifyPasswordAgainstHash(input.password, userRow.password_hash);
  const validPassword = passwordCheck.valid;
  if (passwordCheck.needsRehash) {
    const nextHash = await bcrypt.hash(withPasswordPepper(input.password), 10);
    db.prepare("UPDATE users SET password_hash = ? WHERE id = ?").run(nextHash, userRow.id);
  }

  if (!validPassword) {
    throw new HttpError(401, "Invalid phone or password");
  }

  const now = nowIso();
  db.prepare("UPDATE users SET updated_at = ?, last_seen_at = ? WHERE id = ?").run(
    now,
    now,
    userRow.id
  );

  const user = mapUser(userRow);
  const token = signToken({ userId: user.id, login: user.login, tag: user.tag });

  return { token, user };
}

export async function updateUserProfile(
  userId: string,
  input: {
    displayName?: string;
    currentPassword?: string;
    newPassword?: string;
  }
): Promise<{ user: UserRecord }> {
  const userRow = db
    .prepare(
      `SELECT id, display_name, password_hash
       FROM users
       WHERE id = ?`
    )
    .get(userId) as
    | {
        id: string;
        display_name: string;
        password_hash: string;
      }
    | undefined;

  if (!userRow) {
    throw new HttpError(404, "User not found");
  }

  const nextDisplayName = input.displayName?.trim();
  const shouldUpdateDisplayName =
    typeof nextDisplayName === "string" && nextDisplayName !== userRow.display_name;

  let nextPasswordHash: string | null = null;
  if (input.currentPassword && input.newPassword) {
    const passwordCheck = await verifyPasswordAgainstHash(
      input.currentPassword,
      userRow.password_hash
    );

    if (!passwordCheck.valid) {
      throw new HttpError(401, "Invalid current password");
    }

    nextPasswordHash = await bcrypt.hash(withPasswordPepper(input.newPassword), 10);
  }

  if (!shouldUpdateDisplayName && !nextPasswordHash) {
    return {
      user: getUserById(userId)
    };
  }

  const now = nowIso();
  db.prepare(
    `UPDATE users
     SET display_name = ?, password_hash = ?, updated_at = ?
     WHERE id = ?`
  ).run(
    shouldUpdateDisplayName ? nextDisplayName! : userRow.display_name,
    nextPasswordHash ?? userRow.password_hash,
    now,
    userId
  );

  return {
    user: getUserById(userId)
  };
}

export async function uploadUserAvatar(
  userId: string,
  file: Express.Multer.File
): Promise<{ user: UserRecord }> {
  const userRow = db
    .prepare(
      `SELECT id, avatar_key
       FROM users
       WHERE id = ?`
    )
    .get(userId) as
    | {
        id: string;
        avatar_key: string | null;
      }
    | undefined;

  if (!userRow) {
    throw new HttpError(404, "User not found");
  }

  const normalizedMime = file.mimetype.toLowerCase();
  if (!Object.prototype.hasOwnProperty.call(AVATAR_MIME_TO_EXTENSION, normalizedMime)) {
    throw new HttpError(415, "Unsupported avatar format. Use JPG, PNG, WEBP, GIF or AVIF");
  }

  if (file.size > MAX_AVATAR_BYTES) {
    throw new HttpError(413, "Avatar is too large. Max size is 5MB");
  }

  const extension = getAvatarExtension(file);
  const avatarKey = `avatars/${userId}/${Date.now()}-${generateId().slice(0, 10)}.${extension}`;
  const previousAvatarKey = userRow.avatar_key;

  await objectStorage.putObject({
    key: avatarKey,
    body: file.buffer,
    contentType: normalizedMime
  });

  db.prepare(
    `UPDATE users
     SET avatar_key = ?, avatar_mime_type = ?, updated_at = ?
     WHERE id = ?`
  ).run(avatarKey, normalizedMime, nowIso(), userId);

  if (previousAvatarKey && previousAvatarKey !== avatarKey) {
    await objectStorage.deleteObject(previousAvatarKey);
  }

  return {
    user: getUserById(userId)
  };
}

export async function uploadUserBanner(
  userId: string,
  file: Express.Multer.File
): Promise<{ user: UserRecord }> {
  const userRow = db
    .prepare(
      `SELECT id, banner_key
       FROM users
       WHERE id = ?`
    )
    .get(userId) as
    | {
        id: string;
        banner_key: string | null;
      }
    | undefined;

  if (!userRow) {
    throw new HttpError(404, "User not found");
  }

  const normalizedMime = file.mimetype.toLowerCase();
  if (!Object.prototype.hasOwnProperty.call(AVATAR_MIME_TO_EXTENSION, normalizedMime)) {
    throw new HttpError(415, "Unsupported banner format. Use JPG, PNG, WEBP, GIF or AVIF");
  }

  if (file.size > MAX_BANNER_BYTES) {
    throw new HttpError(413, "Banner is too large. Max size is 8MB");
  }

  const extension = getAvatarExtension(file);
  const bannerKey = `banners/${userId}/${Date.now()}-${generateId().slice(0, 10)}.${extension}`;
  const previousBannerKey = userRow.banner_key;

  await objectStorage.putObject({
    key: bannerKey,
    body: file.buffer,
    contentType: normalizedMime
  });

  db.prepare(
    `UPDATE users
     SET banner_key = ?, banner_mime_type = ?, updated_at = ?
     WHERE id = ?`
  ).run(bannerKey, normalizedMime, nowIso(), userId);

  if (previousBannerKey && previousBannerKey !== bannerKey) {
    await objectStorage.deleteObject(previousBannerKey);
  }

  return {
    user: getUserById(userId)
  };
}

export function getUserById(userId: string): UserRecord {
  const userRow = db
    .prepare(
      `SELECT id, login, tag, display_name, created_at
              , last_seen_at, avatar_key, banner_key, coins_balance, selected_avatar_frame_key
       FROM users
       WHERE id = ?`
    )
    .get(userId) as
    | {
        id: string;
        login: string;
        tag: string;
        display_name: string;
        created_at: string;
        last_seen_at: string | null;
        avatar_key: string | null;
        banner_key: string | null;
        coins_balance: number | null;
        selected_avatar_frame_key: string | null;
      }
    | undefined;

  if (!userRow) {
    throw new HttpError(404, "User not found");
  }

  return mapUser(userRow);
}
