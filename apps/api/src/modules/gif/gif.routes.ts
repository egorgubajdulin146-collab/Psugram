import crypto from "node:crypto";
import { Router } from "express";
import { z } from "zod";
import { env } from "../../config/env";
import { requireAuth } from "../../shared/middleware/auth";
import { asyncHandler, HttpError } from "../../shared/utils/http";

const searchSchema = z.object({
  q: z.string().trim().min(1).max(120)
});

export const gifRouter = Router();

gifRouter.get(
  "/search",
  requireAuth,
  asyncHandler(async (req, res) => {
    const { q } = searchSchema.parse(req.query);

    if (!env.TENOR_API_KEY) {
      res.json({
        gifs: [],
        disabled: true,
        reason: "TENOR_API_KEY is not configured on API server"
      });
      return;
    }

    const params = new URLSearchParams({
      key: env.TENOR_API_KEY,
      client_key: env.TENOR_CLIENT_KEY,
      q,
      limit: "16",
      media_filter: "tinygif,gif",
      contentfilter: "medium"
    });

    let response: Response;
    try {
      response = await fetch(`https://tenor.googleapis.com/v2/search?${params.toString()}`);
    } catch {
      throw new HttpError(502, "Cannot reach Tenor API from server network");
    }

    if (!response.ok) {
      throw new HttpError(502, `Tenor API is unavailable (status ${response.status})`);
    }

    const payload = (await response.json()) as {
      results?: Array<{
        id?: string;
        content_description?: string;
        media_formats?: {
          gif?: { url?: string };
          tinygif?: { url?: string };
        };
      }>;
    };

    const gifs = (payload.results ?? [])
      .map((item) => {
        const gifUrl = item.media_formats?.gif?.url;
        const previewUrl = item.media_formats?.tinygif?.url ?? gifUrl;

        if (!gifUrl || !previewUrl) {
          return null;
        }

        return {
          id: item.id ?? crypto.randomUUID(),
          title: item.content_description ?? "GIF",
          previewUrl,
          url: gifUrl
        };
      })
      .filter((item): item is NonNullable<typeof item> => Boolean(item));

    res.json({ gifs, disabled: false, reason: null });
  })
);
