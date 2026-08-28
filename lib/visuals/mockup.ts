import path from "node:path";
import { promises as fs } from "node:fs";
import { chromium, type Browser } from "playwright";
import type { Fix, ListingFacts } from "@/types";

/**
 * Renders the "recommended" half of each before/after pair.
 *
 * These are explicitly mockups, not renders of a real page — every one carries a RECOMMENDED
 * banner so a screenshot of the corrected state can never be mistaken for the live listing.
 * They imitate remax.ca's own visual language so the pair reads as one continuous comparison.
 */

const SHOTS_DIR = path.join(process.cwd(), "public", "shots");

const NAVY = "#0a1f5c";
const GOOD = "#1b8a5a";
const PAGE_BG = "#faf9f7";

const FRAME = (body: string, w: number) => `<!doctype html>
<html><head><meta charset="utf-8"><style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body {
    width: ${w}px; background: ${PAGE_BG};
    font-family: "Poppins", system-ui, -apple-system, "Segoe UI", sans-serif;
    color: #1a1a1a; -webkit-font-smoothing: antialiased;
  }
  .banner {
    background: ${GOOD}; color: #fff; font-size: 12px; font-weight: 700;
    letter-spacing: .12em; padding: 7px 16px; text-transform: uppercase;
  }
  .pad { padding: 20px; }
  .sect { font-size: 17px; font-weight: 700; color: ${NAVY}; letter-spacing: .02em;
          padding-bottom: 12px; border-bottom: 1px solid #d8d8d8; margin-bottom: 16px; }
  .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 18px 24px; }
  .k { font-size: 15px; font-weight: 700; color: ${NAVY}; }
  .v { font-size: 15px; color: #333; margin-top: 3px; }
  .add { background: #e7f5ee; border-left: 3px solid ${GOOD}; padding: 8px 10px; margin: -8px -10px; border-radius: 3px; }
  .add .k::after { content: " NEW"; font-size: 10px; color: ${GOOD}; letter-spacing: .1em; }
  .note { margin-top: 18px; padding-top: 14px; border-top: 1px dashed #ccc;
          font-size: 13px; color: #555; line-height: 1.55; }
</style></head><body>${body}</body></html>`;

/** The spec section as it would look with the missing field supplied. */
function dataMockup(section: string, rows: [string, string][], addedLabel: string, note: string, w: number) {
  const cells = rows
    .map(
      ([k, v]) =>
        `<div class="${k === addedLabel ? "add" : ""}"><div class="k">${k}</div><div class="v">${v}</div></div>`,
    )
    .join("");
  return FRAME(
    `<div class="banner">Recommended — not the live listing</div>
     <div class="pad">
       <div class="sect">${section}</div>
       <div class="grid">${cells}</div>
       <div class="note">${note}</div>
     </div>`,
    w,
  );
}

/** The gallery with the missing media type present as the first frame. */
function mediaMockup(heroUrl: string | null, kind: "video" | "tour", photoCount: number, note: string, w: number) {
  const isVideo = kind === "video";
  const badge = isVideo ? "VIDEO" : "3D TOUR";
  const glyph = isVideo
    ? `<svg width="34" height="34" viewBox="0 0 24 24" fill="#fff"><path d="M8 5v14l11-7z"/></svg>`
    : `<svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2"><path d="M12 2 3 7v10l9 5 9-5V7z"/><path d="M3 7l9 5 9-5M12 12v10"/></svg>`;
  const hero = heroUrl
    ? `<img src="${heroUrl}" style="width:100%;height:340px;object-fit:cover;display:block"/>`
    : `<div style="width:100%;height:340px;background:#ddd"></div>`;

  return FRAME(
    `<div class="banner">Recommended — not the live listing</div>
     <div class="pad">
       <div style="position:relative;border-radius:4px;overflow:hidden">
         ${hero}
         <div style="position:absolute;inset:0;background:rgba(0,0,0,.28);display:flex;align-items:center;justify-content:center">
           <div style="width:78px;height:78px;border-radius:50%;background:rgba(0,0,0,.55);border:3px solid #fff;display:flex;align-items:center;justify-content:center">${glyph}</div>
         </div>
         <div style="position:absolute;top:12px;left:12px;background:${GOOD};color:#fff;font-size:11px;font-weight:700;letter-spacing:.1em;padding:5px 10px;border-radius:3px">${badge}</div>
       </div>
       <div style="display:flex;gap:10px;margin-top:14px;align-items:center">
         <div style="border:2px solid ${GOOD};border-radius:4px;padding:8px 14px;font-size:13px;font-weight:600;color:${NAVY}">
           ${isVideo ? "▶ VIDEO" : "◇ 3D TOUR"} + ${photoCount} PHOTOS
         </div>
         <div style="font-size:13px;color:#555">first frame in the carousel</div>
       </div>
       <div class="note">${note}</div>
     </div>`,
    w,
  );
}

async function renderHtml(html: string, file: string, width: number): Promise<string> {
  await fs.mkdir(SHOTS_DIR, { recursive: true });
  let browser: Browser | null = null;
  try {
    browser = await chromium.launch();
    const page = await browser.newPage({ viewport: { width, height: 400 }, deviceScaleFactor: 2 });
    await page.setContent(html, { waitUntil: "networkidle" });
    // Screenshot the body rather than the page: the body sizes to its content, so the mockup has
    // no dead whitespace padding it out to the viewport height.
    await page.locator("body").screenshot({ path: path.join(SHOTS_DIR, file) });
    return `/shots/${file}`;
  } finally {
    await browser?.close();
  }
}

export interface MockupSpec {
  html: string;
  file: string;
  width: number;
}

/** Build the recommended-state mockup for one fix, or null when a fix has no visual form. */
export function mockupFor(fix: Fix, facts: ListingFacts, slug: string): MockupSpec | null {
  const W = 720;

  if (fix.label.includes("Infinite Creator")) {
    return {
      width: W,
      file: `${slug}-after-video.png`,
      html: mediaMockup(
        facts.images[0] ?? null,
        "video",
        facts.images.length,
        `Infinite Creator generates this from the ${facts.images.length} photos already on the listing. ` +
          `Leading the carousel with video is worth <b>+${fix.points} points</b>.`,
        W,
      ),
    };
  }

  if (fix.label.includes("3D or virtual tour")) {
    return {
      width: W,
      file: `${slug}-after-tour.png`,
      html: mediaMockup(
        facts.images[0] ?? null,
        "tour",
        facts.images.length,
        `A Matterport or iGuide tour surfaces as its own carousel entry. Worth <b>+${fix.points} points</b>, ` +
          `and it is what keeps relocating buyers on the page.`,
        W,
      ),
    };
  }

  if (fix.dimension === "data") {
    const field = fix.label.replace(/^Fill in /, "");
    const target = FIELD_BY_LABEL[field];
    if (!target) return null;

    const { section, mlsLabel, placeholder } = FIELD_MOCKUP[target];

    // Rows come only from what was actually scraped — never invent property attributes. A
    // fabricated "Construction Materials" on someone else's listing would be worse than no mockup.
    const rows: [string, string][] = SECTION_ROWS[section]
      .map(([key, label]): [string, string] | null => {
        if (key === target) return [mlsLabel, placeholder];
        const v = facts[key];
        return v === null || v === "" ? null : [label, String(v)];
      })
      .filter((r): r is [string, string] => r !== null);

    return {
      width: W,
      file: `${slug}-after-${field.replace(/\s+/g, "-")}.png`,
      html: dataMockup(
        section,
        rows,
        mlsLabel,
        `Supplying ${field} completes the section and is worth <b>+${fix.points} points</b>. ` +
          `The value shown is a placeholder — enter the real one from the MLS record.`,
        W,
      ),
    };
  }

  return null;
}

/** Which section each field belongs to, its MLS label, and an illustrative placeholder value. */
const FIELD_MOCKUP: Record<string, { section: string; mlsLabel: string; placeholder: string }> = {
  bedrooms: { section: "INTERIOR", mlsLabel: "Bedrooms Total", placeholder: "3" },
  bathrooms: { section: "INTERIOR", mlsLabel: "Bathrooms Total", placeholder: "2" },
  livingAreaSqft: { section: "INTERIOR", mlsLabel: "Living Area Range", placeholder: "1500-2000" },
  yearBuilt: { section: "BUILDING AND CONSTRUCTION", mlsLabel: "Year Built", placeholder: "1908" },
  stories: { section: "BUILDING AND CONSTRUCTION", mlsLabel: "Stories Total", placeholder: "2" },
  lotSize: { section: "EXTERIOR AND LOT", mlsLabel: "Lot Size Dimensions", placeholder: "25 X 120 Ft" },
  parking: { section: "EXTERIOR AND LOT", mlsLabel: "Parking Total", placeholder: "1" },
};

/** Reverse of FIELD_LABELS, so a fix label maps back to the fact key. */
const FIELD_BY_LABEL: Record<string, keyof ListingFacts> = {
  "bedroom count": "bedrooms",
  "bathroom count": "bathrooms",
  "square footage": "livingAreaSqft",
  "lot size": "lotSize",
  parking: "parking",
  "year built": "yearBuilt",
  storeys: "stories",
};

/** The fields each section displays, in page order, as [fact key, MLS label]. */
const SECTION_ROWS: Record<string, [keyof ListingFacts, string][]> = {
  INTERIOR: [
    ["bedrooms", "Bedrooms Total"],
    ["bathrooms", "Bathrooms Total"],
    ["livingAreaText", "Living Area Range"],
    ["livingAreaSqft", "Living Area Range"],
  ],
  "BUILDING AND CONSTRUCTION": [
    ["propertyType", "Property Type"],
    ["stories", "Stories Total"],
    ["yearBuilt", "Year Built"],
  ],
  "EXTERIOR AND LOT": [
    ["lotSize", "Lot Size Dimensions"],
    ["parking", "Parking Total"],
  ],
};

export async function renderMockup(spec: MockupSpec): Promise<string> {
  return renderHtml(spec.html, spec.file, spec.width);
}
