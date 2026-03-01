import fs from "node:fs";
import path from "node:path";

export const AVATAR_FRAME_PRICE_COINS = 500;

export type AvatarFrameCatalogItem = {
  key: string;
  name: string;
  priceCoins: number;
};

let cachedAvatarFrameCatalog: AvatarFrameCatalogItem[] | null = null;
let loggedCatalogWarning = false;

function toTitleCaseFromFileKey(fileKey: string): string {
  return fileKey
    .split(/[_-]+/)
    .filter(Boolean)
    .map((chunk) => chunk.charAt(0).toUpperCase() + chunk.slice(1))
    .join(" ");
}

export function getAvatarFrameCatalog(): AvatarFrameCatalogItem[] {
  if (cachedAvatarFrameCatalog) {
    return cachedAvatarFrameCatalog;
  }

  const candidateDirs = [
    path.resolve(process.cwd(), "shop"),
    path.resolve(process.cwd(), "apps/web/public/shop"),
    path.resolve(__dirname, "../../../../../shop"),
    path.resolve(__dirname, "../../../../../apps/web/public/shop")
  ];

  let entries: string[] | null = null;
  let resolvedShopDir: string | null = null;

  for (const candidateDir of candidateDirs) {
    try {
      const stat = fs.statSync(candidateDir);
      if (!stat.isDirectory()) {
        continue;
      }
      const candidateEntries = fs.readdirSync(candidateDir);
      if (!candidateEntries.some((entry) => /\.png$/i.test(entry))) {
        continue;
      }
      entries = candidateEntries;
      resolvedShopDir = candidateDir;
      break;
    } catch {
      continue;
    }
  }

  if (!entries || !resolvedShopDir) {
    if (!loggedCatalogWarning) {
      loggedCatalogWarning = true;
      console.warn(
        `[shop] Avatar frame catalog directory not found. Checked: ${candidateDirs.join(", ")}`
      );
    }
    cachedAvatarFrameCatalog = [];
    return cachedAvatarFrameCatalog;
  }

  cachedAvatarFrameCatalog = entries
    .filter((entry) => /\.png$/i.test(entry))
    .map((entry) => path.parse(entry).name.trim().toLowerCase())
    .filter(Boolean)
    .sort((a, b) => a.localeCompare(b))
    .map((key) => ({
      key,
      name: toTitleCaseFromFileKey(key),
      priceCoins: AVATAR_FRAME_PRICE_COINS
    }));

  if (cachedAvatarFrameCatalog.length > 0) {
    console.log(
      `[shop] Loaded ${cachedAvatarFrameCatalog.length} avatar frame(s) from ${resolvedShopDir}`
    );
  }

  return cachedAvatarFrameCatalog;
}

export function isKnownAvatarFrameKey(value: string): boolean {
  const normalized = value.trim().toLowerCase();
  return getAvatarFrameCatalog().some((item) => item.key === normalized);
}
