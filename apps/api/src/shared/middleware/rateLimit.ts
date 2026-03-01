import { Request, Response, NextFunction, RequestHandler } from "express";

type CounterState = {
  resetAt: number;
  hits: number;
};

const counters = new Map<string, CounterState>();

function cleanupOldCounters(now: number): void {
  if (counters.size < 10_000) {
    return;
  }

  for (const [key, value] of counters.entries()) {
    if (value.resetAt <= now) {
      counters.delete(key);
    }
  }
}

export function createRateLimiter(options: {
  keyPrefix: string;
  windowMs: number;
  maxHits: number;
  keyResolver?: (req: Request) => string;
}): RequestHandler {
  const windowMs = Math.max(1_000, options.windowMs);
  const maxHits = Math.max(1, options.maxHits);

  return (req: Request, res: Response, next: NextFunction) => {
    const now = Date.now();
    cleanupOldCounters(now);

    const keyPart = options.keyResolver
      ? options.keyResolver(req)
      : req.authUser?.userId ?? req.ip ?? "unknown";
    const key = `${options.keyPrefix}:${keyPart}`;
    const existing = counters.get(key);

    if (!existing || existing.resetAt <= now) {
      counters.set(key, {
        resetAt: now + windowMs,
        hits: 1
      });
      next();
      return;
    }

    existing.hits += 1;
    const retryAfterSeconds = Math.max(1, Math.ceil((existing.resetAt - now) / 1000));
    res.setHeader("Retry-After", String(retryAfterSeconds));

    if (existing.hits > maxHits) {
      res.status(429).json({
        message: "Too many requests. Please slow down."
      });
      return;
    }

    next();
  };
}
