import { db } from "../../db/client";
import { generateId } from "./id";
import { nowIso } from "./time";

export function appendAuditLog(
  action: string,
  options?: {
    userId?: string | null;
    meta?: Record<string, unknown>;
  }
): void {
  const logId = generateId();
  const userId = options?.userId ?? null;
  const metaJson = options?.meta ? JSON.stringify(options.meta) : null;

  db.prepare(
    `INSERT INTO audit_logs (id, user_id, action, meta_json, created_at)
     VALUES (?, ?, ?, ?, ?)`
  ).run(logId, userId, action, metaJson, nowIso());
}
