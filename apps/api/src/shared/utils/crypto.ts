import crypto from "node:crypto";
import { env } from "../../config/env";

const ENCRYPTION_PREFIX = "enc:v1";
const messageKey = crypto
  .createHash("sha256")
  .update(env.MESSAGE_ENCRYPTION_SECRET)
  .digest();
const attachmentKey = crypto
  .createHash("sha256")
  .update(env.ATTACHMENT_ENCRYPTION_SECRET)
  .digest();
const ATTACHMENT_MAGIC = Buffer.from("DCF1");
const ATTACHMENT_IV_BYTES = 12;
const ATTACHMENT_TAG_BYTES = 16;

export function encryptMessageContent(value: string): string {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", messageKey, iv);
  const encrypted = Buffer.concat([cipher.update(value, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();

  return `${ENCRYPTION_PREFIX}:${iv.toString("base64")}:${tag.toString("base64")}:${encrypted.toString("base64")}`;
}

export function decryptMessageContent(payload: string): string {
  if (!payload.startsWith(`${ENCRYPTION_PREFIX}:`)) {
    return payload;
  }

  const [, , ivRaw, tagRaw, encryptedRaw] = payload.split(":");

  if (!ivRaw || !tagRaw || !encryptedRaw) {
    return "[Message unavailable]";
  }

  try {
    const decipher = crypto.createDecipheriv(
      "aes-256-gcm",
      messageKey,
      Buffer.from(ivRaw, "base64")
    );
    decipher.setAuthTag(Buffer.from(tagRaw, "base64"));

    const decrypted = Buffer.concat([
      decipher.update(Buffer.from(encryptedRaw, "base64")),
      decipher.final()
    ]);

    return decrypted.toString("utf8");
  } catch {
    return "[Message unavailable]";
  }
}

export function withPasswordPepper(password: string): string {
  return `${password}${env.PASSWORD_PEPPER}`;
}

export function encryptAttachmentBuffer(input: Buffer): Buffer {
  const iv = crypto.randomBytes(ATTACHMENT_IV_BYTES);
  const cipher = crypto.createCipheriv("aes-256-gcm", attachmentKey, iv);
  const encrypted = Buffer.concat([cipher.update(input), cipher.final()]);
  const tag = cipher.getAuthTag();

  return Buffer.concat([ATTACHMENT_MAGIC, iv, tag, encrypted]);
}

export function decryptAttachmentBuffer(payload: Buffer): Buffer {
  const minLength =
    ATTACHMENT_MAGIC.length + ATTACHMENT_IV_BYTES + ATTACHMENT_TAG_BYTES;

  // Legacy attachments (before encryption rollout) are returned as-is.
  if (
    payload.length < minLength ||
    !payload.subarray(0, ATTACHMENT_MAGIC.length).equals(ATTACHMENT_MAGIC)
  ) {
    return payload;
  }

  const ivStart = ATTACHMENT_MAGIC.length;
  const ivEnd = ivStart + ATTACHMENT_IV_BYTES;
  const tagEnd = ivEnd + ATTACHMENT_TAG_BYTES;

  const iv = payload.subarray(ivStart, ivEnd);
  const tag = payload.subarray(ivEnd, tagEnd);
  const encrypted = payload.subarray(tagEnd);

  try {
    const decipher = crypto.createDecipheriv("aes-256-gcm", attachmentKey, iv);
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(encrypted), decipher.final()]);
  } catch {
    throw new Error("Attachment decryption failed");
  }
}
