import { Router } from "express";
import multer from "multer";
import { env } from "../../config/env";
import { requireAuth } from "../../shared/middleware/auth";
import { createRateLimiter } from "../../shared/middleware/rateLimit";
import { appendAuditLog } from "../../shared/utils/audit";
import { asyncHandler } from "../../shared/utils/http";
import {
  getUserById,
  loginUser,
  registerUser,
  updateUserProfile,
  uploadUserAvatar,
  uploadUserBanner
} from "./auth.service";
import { loginSchema, registerSchema, updateProfileSchema } from "./auth.schemas";

export const authRouter = Router();
const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: env.MAX_ATTACHMENT_MB * 1024 * 1024
  }
});
const registerLimiter = createRateLimiter({
  keyPrefix: "auth-register",
  windowMs: 60_000,
  maxHits: 8
});
const loginLimiter = createRateLimiter({
  keyPrefix: "auth-login",
  windowMs: 60_000,
  maxHits: 14
});

authRouter.post(
  "/register",
  registerLimiter,
  asyncHandler(async (req, res) => {
    const parsed = registerSchema.parse(req.body);
    const result = await registerUser(parsed);
    appendAuditLog("auth.register", {
      userId: result.user.id,
      meta: { phone: parsed.phone }
    });
    res.status(201).json(result);
  })
);

authRouter.post(
  "/login",
  loginLimiter,
  asyncHandler(async (req, res) => {
    const parsed = loginSchema.parse(req.body);
    const result = await loginUser(parsed);
    appendAuditLog("auth.login", {
      userId: result.user.id,
      meta: { phone: parsed.phone }
    });
    res.json(result);
  })
);

authRouter.get(
  "/me",
  requireAuth,
  asyncHandler(async (req, res) => {
    const user = getUserById(req.authUser!.userId);
    res.json({ user });
  })
);

authRouter.patch(
  "/me",
  requireAuth,
  asyncHandler(async (req, res) => {
    const parsed = updateProfileSchema.parse(req.body);
    const result = await updateUserProfile(req.authUser!.userId, {
      displayName: parsed.displayName,
      currentPassword: parsed.currentPassword,
      newPassword: parsed.newPassword
    });
    appendAuditLog("auth.profile.update", {
      userId: req.authUser!.userId,
      meta: {
        updatedDisplayName: typeof parsed.displayName === "string",
        updatedPassword: typeof parsed.newPassword === "string"
      }
    });
    res.json(result);
  })
);

authRouter.post(
  "/me/avatar",
  requireAuth,
  upload.single("avatar"),
  asyncHandler(async (req, res) => {
    if (!req.file) {
      res.status(400).json({ message: "Avatar file is required" });
      return;
    }

    const result = await uploadUserAvatar(req.authUser!.userId, req.file);
    appendAuditLog("auth.profile.avatar.update", {
      userId: req.authUser!.userId,
      meta: {
        mimeType: req.file.mimetype,
        sizeBytes: req.file.size
      }
    });
    res.json(result);
  })
);

authRouter.post(
  "/me/banner",
  requireAuth,
  upload.single("banner"),
  asyncHandler(async (req, res) => {
    if (!req.file) {
      res.status(400).json({ message: "Banner file is required" });
      return;
    }

    const result = await uploadUserBanner(req.authUser!.userId, req.file);
    appendAuditLog("auth.profile.banner.update", {
      userId: req.authUser!.userId,
      meta: {
        mimeType: req.file.mimetype,
        sizeBytes: req.file.size
      }
    });
    res.json(result);
  })
);
