import crypto from "node:crypto";

export function generateId(): string {
  return crypto.randomUUID().replace(/-/g, "");
}

export function generateTagSuffix(): string {
  const value = crypto.randomInt(0, 100000);
  return value.toString().padStart(5, "0");
}
