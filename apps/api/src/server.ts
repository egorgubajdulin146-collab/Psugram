import http from "node:http";
import cors from "cors";
import express from "express";
import helmet from "helmet";
import multer from "multer";
import { ZodError } from "zod";
import { env } from "./config/env";
import { runMigrations } from "./db/migrate";
import { authRouter } from "./modules/auth/auth.routes";
import { dmRouter } from "./modules/dm/dm.routes";
import { e2eeRouter } from "./modules/e2ee/e2ee.routes";
import { emojiRouter } from "./modules/emoji/emoji.routes";
import { gifRouter } from "./modules/gif/gif.routes";
import { linkPreviewRouter } from "./modules/link-preview/linkPreview.routes";
import { shopRouter } from "./modules/shop/shop.routes";
import { serverInvitesRouter, serversRouter } from "./modules/servers/servers.routes";
import { usersRouter } from "./modules/users/users.routes";
import { HttpError } from "./shared/utils/http";
import { setupWsRealtime } from "./shared/realtime/wsHub";

runMigrations();

const app = express();
const configuredOrigins = env.WEB_ORIGIN.split(",")
  .map((origin) => origin.trim())
  .filter(Boolean);
const localDevOrigins = [
  "http://localhost:5173",
  "http://127.0.0.1:5173",
  "http://[::1]:5173",
  "https://localhost:5173",
  "https://127.0.0.1:5173",
  "https://[::1]:5173"
];
const allowedOrigins = Array.from(new Set([...configuredOrigins, ...localDevOrigins]));
const allowAnyOrigin = allowedOrigins.includes("*");

app.use(
  cors({
    origin: (origin, callback) => {
      if (!origin || allowAnyOrigin || allowedOrigins.includes(origin)) {
        callback(null, true);
        return;
      }

      callback(new Error(`CORS blocked origin: ${origin}`));
    },
    credentials: false
  })
);
app.use(helmet());
app.use(express.json({ limit: "1mb" }));

app.get("/health", (_req, res) => {
  res.json({ ok: true, service: "discord-clone-api" });
});

app.use("/api/auth", authRouter);
app.use("/api/users", usersRouter);
app.use("/api/server-invites", serverInvitesRouter);
app.use("/api/servers", serversRouter);
app.use("/api/shop", shopRouter);
app.use("/api/dms", dmRouter);
app.use("/api/e2ee", e2eeRouter);
app.use("/api/system/emojis", emojiRouter);
app.use("/api/system/gifs", gifRouter);
app.use("/api/system/link-preview", linkPreviewRouter);

app.use((_req, res) => {
  res.status(404).json({ message: "Route not found" });
});

app.use((error: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  if (error instanceof ZodError) {
    res.status(422).json({
      message: "Validation error",
      errors: error.flatten()
    });
    return;
  }

  if (error instanceof HttpError) {
    res.status(error.status).json({
      message: error.message,
      details: error.details ?? null
    });
    return;
  }

  if (error instanceof multer.MulterError) {
    if (error.code === "LIMIT_FILE_SIZE") {
      res.status(413).json({
        message: `Attachment is too large. Max size is ${env.MAX_ATTACHMENT_MB}MB`
      });
      return;
    }

    res.status(400).json({ message: `Upload failed: ${error.message}` });
    return;
  }

  console.error(error);
  res.status(500).json({ message: "Internal server error" });
});

const server = http.createServer(app);
setupWsRealtime(server);

server.listen(env.PORT, () => {
  console.log(`API started on http://localhost:${env.PORT}`);
  if (env.STORAGE_DRIVER === "s3") {
    console.log(
      `[storage] driver=s3 bucket=${env.S3_BUCKET} endpoint=${env.S3_ENDPOINT || "aws-default"} pathStyle=${env.S3_FORCE_PATH_STYLE}`
    );
  } else {
    console.log(`[storage] driver=local dir=${env.UPLOAD_DIR}`);
  }
});
