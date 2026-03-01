import { Router } from "express";
import { z } from "zod";
import { requireAuth } from "../../shared/middleware/auth";
import { asyncHandler, HttpError } from "../../shared/utils/http";

const linkPreviewSchema = z.object({
  url: z.string().url().max(2000)
});

function extractMeta(html: string, key: string): string | null {
  const regex = new RegExp(
    `<meta[^>]+(?:property|name)=["']${key}["'][^>]+content=["']([^"']+)["'][^>]*>`,
    "i"
  );
  const match = html.match(regex);
  return match?.[1]?.trim() ?? null;
}

function extractTitle(html: string): string | null {
  const match = html.match(/<title[^>]*>([^<]+)<\/title>/i);
  return match?.[1]?.trim() ?? null;
}

function toAbsoluteUrl(maybeUrl: string | null, baseUrl: string): string | null {
  if (!maybeUrl) {
    return null;
  }

  try {
    return new URL(maybeUrl, baseUrl).toString();
  } catch {
    return null;
  }
}

export const linkPreviewRouter = Router();

linkPreviewRouter.get(
  "/",
  requireAuth,
  asyncHandler(async (req, res) => {
    const { url } = linkPreviewSchema.parse(req.query);

    let target: URL;
    try {
      target = new URL(url);
    } catch {
      throw new HttpError(422, "Invalid URL");
    }

    if (!["http:", "https:"].includes(target.protocol)) {
      throw new HttpError(422, "Only http/https links are supported");
    }

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 8000);

    let response: Response;
    try {
      response = await fetch(target.toString(), {
        redirect: "follow",
        signal: controller.signal,
        headers: {
          "User-Agent": "DiscordCloneBot/0.1 (+link-preview)"
        }
      });
    } catch {
      throw new HttpError(502, "Cannot fetch target URL");
    } finally {
      clearTimeout(timeout);
    }

    if (!response.ok) {
      throw new HttpError(502, `Link is unavailable (status ${response.status})`);
    }

    const contentType = response.headers.get("content-type") ?? "";

    if (!contentType.includes("text/html")) {
      res.json({ preview: null });
      return;
    }

    const html = (await response.text()).slice(0, 500_000);

    const title = extractMeta(html, "og:title") ?? extractTitle(html);
    const description =
      extractMeta(html, "og:description") ?? extractMeta(html, "description");
    const image = toAbsoluteUrl(extractMeta(html, "og:image"), response.url);
    const siteName = extractMeta(html, "og:site_name") ?? target.hostname;

    res.json({
      preview: {
        url: response.url,
        title: title ?? target.hostname,
        description: description ?? null,
        image,
        siteName
      }
    });
  })
);
