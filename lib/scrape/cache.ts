import { promises as fs } from "node:fs";
import path from "node:path";
import type { ListingFacts } from "@/types";
import { scrapeListing } from "./listing";

const CACHE_DIR = path.join(process.cwd(), "cache");

/**
 * Cache key. The host is part of it deliberately: the same listing slug exists on production and
 * in the QA environments, and keying on the path alone lets a QA snapshot masquerade as production
 * (or the reverse) with no visible sign that it happened.
 */
function slug(url: string): string {
  let host = "unknown";
  let tail = "listing";
  try {
    const u = new URL(url);
    host = u.hostname.replace(/^www\./, "");
    tail = u.pathname.replace(/\/$/, "").split("/").pop() || "listing";
  } catch {
    tail = url.split("?")[0].replace(/\/$/, "").split("/").pop() ?? "listing";
  }
  return `${host}__${tail}`.replace(/[^a-z0-9._-]/gi, "_").slice(0, 150);
}

/**
 * A scrape that produced no address, no description and no photos extracted nothing useful —
 * usually a site whose markup this extractor doesn't understand. Caching that is actively harmful:
 * it becomes the "last good snapshot" and is served in preference to future real scrapes.
 */
function isUsable(facts: ListingFacts): boolean {
  return Boolean(facts.address || facts.description || facts.images.length > 0);
}

async function readCache(url: string): Promise<ListingFacts | null> {
  try {
    const raw = await fs.readFile(path.join(CACHE_DIR, `${slug(url)}.json`), "utf8");
    return { ...(JSON.parse(raw) as ListingFacts), fromCache: true };
  } catch {
    return null;
  }
}

/** The one place a snapshot is written. Exported so tooling cannot invent its own key scheme. */
export async function writeCache(facts: ListingFacts): Promise<void> {
  try {
    await fs.mkdir(CACHE_DIR, { recursive: true });
    await fs.writeFile(
      path.join(CACHE_DIR, `${slug(facts.url)}.json`),
      JSON.stringify(facts, null, 2),
      "utf8",
    );
  } catch {
    // A cache write failure must never fail a scrape that already succeeded.
  }
}

/** The key a given URL will be stored under. Exposed for tooling and diagnostics. */
export function cacheKey(url: string): string {
  return slug(url);
}

/**
 * Demo insurance: scrape live, but fall back to the last good snapshot if the site is unreachable
 * or its markup shifted. A stale scorecard beats a dead demo — the UI shows a "cached" badge so
 * nobody is misled about freshness.
 */
export async function scrapeWithCache(url: string): Promise<ListingFacts> {
  try {
    const facts = await scrapeListing(url);

    // A "successful" scrape that extracted nothing means the markup changed or this site isn't
    // supported. Prefer a real snapshot if we have one, and never persist the empty result —
    // writing it would poison the cache for this URL permanently.
    if (!isUsable(facts)) {
      const cached = await readCache(url);
      if (cached) return cached;
      throw new Error(
        `Fetched ${new URL(url).hostname} successfully but extracted no address, description, or photos. ` +
          `The page is probably not a supported listing layout.`,
      );
    }

    await writeCache(facts);
    return facts;
  } catch (err) {
    const cached = await readCache(url);
    if (cached) return cached;
    throw err;
  }
}
