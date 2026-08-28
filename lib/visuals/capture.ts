import path from "node:path";
import { promises as fs } from "node:fs";
import { chromium, type Browser, type Page } from "playwright";
import type { ListingFacts } from "@/types";

/**
 * Region capture runs a real browser, not a fetch.
 *
 * That is not incidental: remax.ca's bot protection rejects plain fetches with a 202 interstitial
 * but lets a real Chromium session through. So scraping stays on fetch (fast, no browser) and only
 * the screenshots pay the browser cost.
 */

export type RegionKey = "gallery" | "details" | "description";

export interface RegionRequest {
  key: RegionKey;
  /** Accordion heading to open first — the spec fields are collapsed by default. */
  expand?: string;
  /** Distinguishes shots of the same region taken with different sections open. */
  variant?: string;
}

/** Which collapsed section on the listing page holds each MLS field. */
export const FIELD_SECTION: Partial<Record<keyof ListingFacts, string>> = {
  bedrooms: "INTERIOR",
  bathrooms: "INTERIOR",
  livingAreaSqft: "INTERIOR",
  yearBuilt: "BUILDING AND CONSTRUCTION",
  stories: "BUILDING AND CONSTRUCTION",
  lotSize: "EXTERIOR AND LOT",
  parking: "EXTERIOR AND LOT",
};

interface RegionSpec {
  anchor: string;
  pad: { left: number; up: number; width: number; height: number };
  title: string;
}

const REGIONS: Record<RegionKey, RegionSpec> = {
  // Left column only. Keeps the frame on the media itself and avoids capturing the listing
  // agent's headshot and phone number, which sit in the right column and are nobody's business here.
  gallery: {
    anchor: "GALLERY VIEW",
    pad: { left: 425, up: 600, width: 645, height: 700 },
    title: "Media gallery",
  },
  details: {
    anchor: "Description",
    pad: { left: 20, up: 40, width: 720, height: 620 },
    title: "Property details",
  },
  description: {
    anchor: "Description",
    pad: { left: 20, up: 40, width: 720, height: 420 },
    title: "Listing description",
  },
};

const UA =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/151.0.0.0 Safari/537.36";

const SHOTS_DIR = path.join(process.cwd(), "public", "shots");

function slugFor(url: string): string {
  return (url.split("?")[0].replace(/\/$/, "").split("/").pop() ?? "listing")
    .replace(/[^a-z0-9-]/gi, "_")
    .slice(0, 80);
}

async function dismissConsent(page: Page): Promise<void> {
  for (const name of [/^continue$/i, /^accept/i, /^got it/i]) {
    const btn = page.getByRole("button", { name }).first();
    if ((await btn.count()) && (await btn.isVisible().catch(() => false))) {
      await btn.click().catch(() => {});
      await page.waitForTimeout(500);
      return;
    }
  }
}

export async function captureRegions(
  url: string,
  requests: RegionRequest[],
): Promise<Record<string, string>> {
  if (requests.length === 0) return {};
  await fs.mkdir(SHOTS_DIR, { recursive: true });

  const slug = slugFor(url);
  const out: Record<string, string> = {};
  let browser: Browser | null = null;

  try {
    browser = await chromium.launch();
    const page = await browser.newPage({ userAgent: UA, viewport: { width: 1440, height: 1000 } });
    await page.goto(url, { waitUntil: "domcontentloaded", timeout: 60_000 });
    await page.waitForTimeout(3_500); // gallery and detail panels hydrate after load
    await dismissConsent(page);

    for (const req of requests) {
      const spec = REGIONS[req.key];
      const id = req.variant ? `${req.key}-${req.variant}` : req.key;
      try {
        if (req.expand) {
          const section = page.getByText(req.expand, { exact: false }).first();
          if (await section.count()) {
            await section.scrollIntoViewIfNeeded().catch(() => {});
            await section.click().catch(() => {});
            await page.waitForTimeout(900); // accordion animates open
          }
        }

        const anchorText = req.expand ?? spec.anchor;
        const anchor = page.getByText(anchorText, { exact: false }).first();
        if (!(await anchor.count())) continue;
        await anchor.scrollIntoViewIfNeeded().catch(() => {});
        await page.waitForTimeout(500);

        const box = await anchor.boundingBox();
        if (!box) continue;

        // When a section was expanded, frame from that heading downward rather than above it.
        const up = req.expand ? 30 : spec.pad.up;
        const clip = {
          x: Math.max(0, box.x - spec.pad.left),
          y: Math.max(0, box.y - up),
          width: spec.pad.width,
          height: spec.pad.height,
        };
        const file = `${slug}-${id}.png`;
        await page.screenshot({ path: path.join(SHOTS_DIR, file), clip });
        out[id] = `/shots/${file}`;
      } catch {
        // A region that can't be located is skipped; the fix still renders, just without a photo.
      }
    }
  } finally {
    await browser?.close();
  }
  return out;
}

export const REGION_TITLES: Record<RegionKey, string> = {
  gallery: REGIONS.gallery.title,
  details: REGIONS.details.title,
  description: REGIONS.description.title,
};
