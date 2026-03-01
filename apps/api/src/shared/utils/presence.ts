import { env } from "../../config/env";

export function isOnline(lastSeenAt: string | null | undefined): boolean {
  if (!lastSeenAt) {
    return false;
  }

  const diffMs = Date.now() - new Date(lastSeenAt).getTime();
  return diffMs <= env.ONLINE_WINDOW_SECONDS * 1000;
}
