import fs from "node:fs";
import path from "node:path";
import dotenv from "dotenv";

dotenv.config();

const apiRoot = path.resolve(__dirname, "../..");
const nodeEnv = process.env.NODE_ENV ?? "development";
const isProduction = nodeEnv === "production";

const legacyDefaultDbPath = path.resolve(apiRoot, "data/discord-clone.sqlite");
const legacyDefaultUploadDir = path.resolve(apiRoot, "uploads");
const defaultPersistentDataRoot = process.env.HOME
  ? path.resolve(process.env.HOME, ".discord-clone")
  : path.resolve("/var/lib/discord-clone");
const defaultDbPath = isProduction
  ? path.resolve(defaultPersistentDataRoot, "discord-clone.sqlite")
  : legacyDefaultDbPath;

const configuredDbPath = process.env.DB_PATH;
const resolvedDbPath = configuredDbPath
  ? path.isAbsolute(configuredDbPath)
    ? configuredDbPath
    : path.resolve(apiRoot, configuredDbPath)
  : defaultDbPath;
const configuredUploadDir = process.env.UPLOAD_DIR;
const hasS3ConfigHints = Boolean(
  process.env.S3_BUCKET ||
    process.env.S3_ACCESS_KEY_ID ||
    process.env.S3_SECRET_ACCESS_KEY ||
    process.env.S3_ENDPOINT
);
const storageDriver = (process.env.STORAGE_DRIVER ?? (hasS3ConfigHints ? "s3" : "local"))
  .trim()
  .toLowerCase();
const resolvedUploadDir = configuredUploadDir
  ? path.isAbsolute(configuredUploadDir)
    ? configuredUploadDir
    : path.resolve(apiRoot, configuredUploadDir)
  : path.resolve(path.dirname(resolvedDbPath), "uploads");

if (!configuredDbPath && isProduction) {
  console.warn(
    `[env] DB_PATH is not set. Using derived path "${resolvedDbPath}". ` +
      "Set absolute DB_PATH in production to keep data persistent across deploys."
  );
}

if (!configuredUploadDir && isProduction) {
  console.warn(
    `[env] UPLOAD_DIR is not set. Using derived path "${resolvedUploadDir}". ` +
      "Set absolute UPLOAD_DIR in production to keep attachments persistent across deploys."
  );
}

if (!configuredDbPath && isProduction && resolvedDbPath !== legacyDefaultDbPath) {
  try {
    if (fs.existsSync(legacyDefaultDbPath) && !fs.existsSync(resolvedDbPath)) {
      fs.mkdirSync(path.dirname(resolvedDbPath), { recursive: true });
      fs.copyFileSync(legacyDefaultDbPath, resolvedDbPath);
      console.warn(
        `[env] Copied legacy DB from "${legacyDefaultDbPath}" to "${resolvedDbPath}" ` +
          "(auto-migration for default production path)."
      );
    }
  } catch (error) {
    console.warn("[env] Failed to auto-copy legacy DB to new default DB_PATH", error);
  }
}

if (!configuredUploadDir && isProduction && resolvedUploadDir !== legacyDefaultUploadDir) {
  try {
    if (fs.existsSync(legacyDefaultUploadDir) && !fs.existsSync(resolvedUploadDir)) {
      fs.mkdirSync(path.dirname(resolvedUploadDir), { recursive: true });
      fs.cpSync(legacyDefaultUploadDir, resolvedUploadDir, { recursive: true });
      console.warn(
        `[env] Copied legacy uploads from "${legacyDefaultUploadDir}" to "${resolvedUploadDir}" ` +
          "(auto-migration for default production path)."
      );
    }
  } catch (error) {
    console.warn("[env] Failed to auto-copy legacy uploads to new default UPLOAD_DIR", error);
  }
}

export const env = {
  NODE_ENV: nodeEnv,
  PORT: Number(process.env.PORT ?? 4000),
  JWT_SECRET: process.env.JWT_SECRET ?? "discord-clone-dev-secret",
  JWT_EXPIRES_IN: process.env.JWT_EXPIRES_IN ?? "14d",
  WEB_ORIGIN: process.env.WEB_ORIGIN ?? "http://localhost:5173",
  DB_PATH: resolvedDbPath,
  PASSWORD_PEPPER: process.env.PASSWORD_PEPPER ?? "discord-clone-dev-pepper",
  MESSAGE_ENCRYPTION_SECRET:
    process.env.MESSAGE_ENCRYPTION_SECRET ?? "discord-clone-dev-message-secret",
  ATTACHMENT_ENCRYPTION_SECRET:
    process.env.ATTACHMENT_ENCRYPTION_SECRET ??
    process.env.MESSAGE_ENCRYPTION_SECRET ??
    "discord-clone-dev-attachment-secret",
  STORAGE_DRIVER: storageDriver === "s3" ? "s3" : "local",
  UPLOAD_DIR: resolvedUploadDir,
  S3_BUCKET: process.env.S3_BUCKET ?? "",
  S3_REGION: process.env.S3_REGION ?? "",
  S3_ENDPOINT: process.env.S3_ENDPOINT ?? "",
  S3_ACCESS_KEY_ID: process.env.S3_ACCESS_KEY_ID ?? "",
  S3_SECRET_ACCESS_KEY: process.env.S3_SECRET_ACCESS_KEY ?? "",
  S3_FORCE_PATH_STYLE: (process.env.S3_FORCE_PATH_STYLE ?? "false").toLowerCase() === "true",
  S3_PREFIX: (process.env.S3_PREFIX ?? "").trim().replace(/^\/+/, "").replace(/\/+$/, ""),
  MAX_ATTACHMENT_MB: Number(process.env.MAX_ATTACHMENT_MB ?? 15),
  MAX_VOICE_ATTACHMENT_MB: Number(process.env.MAX_VOICE_ATTACHMENT_MB ?? 64),
  ONLINE_WINDOW_SECONDS: Number(process.env.ONLINE_WINDOW_SECONDS ?? 45),
  TENOR_API_KEY: process.env.TENOR_API_KEY ?? "",
  TENOR_CLIENT_KEY: process.env.TENOR_CLIENT_KEY ?? "discord-clone-mvp"
} as const;

if (env.STORAGE_DRIVER === "s3") {
  const missing = [
    ["S3_BUCKET", env.S3_BUCKET],
    ["S3_REGION", env.S3_REGION],
    ["S3_ACCESS_KEY_ID", env.S3_ACCESS_KEY_ID],
    ["S3_SECRET_ACCESS_KEY", env.S3_SECRET_ACCESS_KEY]
  ]
    .filter(([, value]) => !value)
    .map(([key]) => key);

  if (missing.length > 0) {
    throw new Error(
      `S3 storage is enabled but required env vars are missing: ${missing.join(", ")}`
    );
  }
}

if (env.STORAGE_DRIVER === "local" && hasS3ConfigHints) {
  console.warn(
    "[env] S3 env vars are present but STORAGE_DRIVER=local. Attachments will be stored locally."
  );
}
