import { NextFunction, Request, Response } from "express";
import jwt from "jsonwebtoken";
import { env } from "../../config/env";
import { db } from "../../db/client";
import { nowIso } from "../utils/time";
import { AuthTokenPayload } from "../types/auth";

export function requireAuth(req: Request, res: Response, next: NextFunction): void {
  const authHeader = req.headers.authorization;
  const queryToken = typeof req.query.token === "string" ? req.query.token : null;

  if ((!authHeader || !authHeader.startsWith("Bearer ")) && !queryToken) {
    res.status(401).json({ message: "Authentication required" });
    return;
  }

  const token = queryToken ?? (authHeader ? authHeader.slice("Bearer ".length) : null);

  if (!token) {
    res.status(401).json({ message: "Authentication required" });
    return;
  }

  try {
    const payload = jwt.verify(token, env.JWT_SECRET) as AuthTokenPayload;
    const now = nowIso();
    db.prepare("UPDATE users SET last_seen_at = ?, updated_at = ? WHERE id = ?").run(
      now,
      now,
      payload.userId
    );
    req.authUser = payload;
    next();
  } catch {
    res.status(401).json({ message: "Invalid token" });
  }
}
