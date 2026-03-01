import fs from "node:fs";
import path from "node:path";
import { env } from "../config/env";

if (env.STORAGE_DRIVER === "local") {
  fs.mkdirSync(env.UPLOAD_DIR, { recursive: true });
}

export function sanitizeFilename(name: string): string {
  return name.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 180) || "file";
}

export function resolveUploadPath(storedName: string): string {
  return path.join(env.UPLOAD_DIR, storedName);
}
