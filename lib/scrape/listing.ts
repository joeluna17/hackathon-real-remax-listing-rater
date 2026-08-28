import type { ListingFacts } from "@/types";

const UA =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/151.0.0.0 Safari/537.36";

/**
 * remax.ca server-renders listing pages, so a plain fetch is enough — no headless browser.
 *
 * Two extraction sources, deliberately ordered by stability:
 *   1. schema.org JSON-LD (RealEstateListing) — address, price, description, all photos, MLS id.
 *      This is a published contract and is the source for every field the scoring actually leans on.
 *   2. The MLS spec table in the rendered markup — beds, baths, lot size, parking. Uses MLS field
 *      labels rather than CSS selectors, which survives redesigns far better.
 *
 * Every field fails soft. A listing missing lot size must still scrape; that gap is a finding,
 * not an error.
 */

interface JsonLdListing {
  name?: string;
  description?: string;
  datePosted?: string;
  image?: string[];
  identifier?: { value?: string };
  offers?: {
    price?: number | string;
    priceCurrency?: string;
    itemOffered?: { "@type"?: string; image?: string[] };
  };
}

function extractJsonLd(html: string): JsonLdListing | null {
  const blocks = [
    ...html.matchAll(
      /<script[^>]*type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g,
    ),
  ].map((m) => m[1]);

  for (const block of blocks) {
    let parsed: unknown;
    try {
      parsed = JSON.parse(block);
    } catch {
      continue; // a malformed block shouldn't sink the whole scrape
    }
    const candidates = Array.isArray(parsed) ? parsed : [parsed];
    for (const c of candidates) {
      if (c && typeof c === "object" && (c as Record<string, unknown>)["@type"] === "RealEstateListing") {
        return c as JsonLdListing;
      }
    }
  }
  return null;
}

/** Strip scripts and tags down to the visible text, where the MLS spec table lives. */
function visibleText(html: string): string {
  return html
    .replace(/<script[\s\S]*?<\/script>/g, " ")
    .replace(/<style[\s\S]*?<\/style>/g, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&[a-z]+;/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Spec table entries read as "<Label> <value>", e.g. "Bedrooms Total 4".
 * Anchoring on the full label avoids the "Bathrooms Partial 1" / "Bathrooms Total 4" collision.
 */
function pick(text: string, label: string, valuePattern: string): string | null {
  const re = new RegExp(`${label}\\s+(${valuePattern})(?=\\s|$)`, "i");
  return text.match(re)?.[1]?.trim() ?? null;
}

/** Reusable value shapes. MLS feeds are inconsistent about commas, decimals, ranges and units. */
const NUM = "[\\d,]+(?:\\.\\d+)?";
const V = {
  int: "\\d[\\d,]*",
  num: NUM,
  range: `${NUM}\\s*-\\s*${NUM}`,
  dims: "[\\d.]+\\s*[xX]\\s*[\\d.]+(?:\\s*(?:Ft|M|Feet|Metres|Meters))?",
  numUnit: `${NUM}(?:\\s*(?:Sq\\s*(?:Ft|M)|Acres|Square\\s*(?:Feet|Meters|Metres)))?`,
} as const;

/**
 * Try each [label, pattern] in priority order and return the first hit.
 *
 * Different MLS boards label the same fact differently — "Living Area Range" on one listing,
 * "Above Grade Finished Area" on another — and a single hardcoded label silently reports a
 * populated field as missing, which then shows up as a bogus "fill this in" recommendation.
 * Order matters: put the most specific label first, since "Living Area" is a prefix of
 * "Living Area Range" and would otherwise shadow it.
 */
function pickAny(text: string, candidates: [label: string, pattern: string][]): string | null {
  for (const [label, pattern] of candidates) {
    const hit = pick(text, label, pattern);
    if (hit) return hit;
  }
  return null;
}

/**
 * Spec-table values run together with the next label ("Residential Stories Total 2"), because the
 * table has no delimiter once tags are stripped. Trim any trailing word that starts a known label.
 */
const LABEL_WORDS = /^(Stories|Total|Type|Size|Features|Range|Units|Dimensions|Partial|Construct\w*|Building|Property|Lot|Parking|Cooling|Heating|Garage|Basement|Structure)$/i;

function trimLabelBleed(v: string | null): string | null {
  if (!v) return null;
  const words = v.trim().split(/\s+/);
  while (words.length > 1 && LABEL_WORDS.test(words[words.length - 1])) words.pop();
  return words.join(" ") || null;
}

function toInt(v: string | null): number | null {
  if (!v) return null;
  const n = Number.parseInt(v.replace(/[^\d]/g, ""), 10);
  return Number.isFinite(n) ? n : null;
}

/**
 * "1100-1500" -> 1300, "1,970" -> 1970.
 *
 * Commas are stripped before matching: otherwise "1,970" parses as the two numbers 1 and 970
 * and averages to 486, silently producing a square footage an order of magnitude too small.
 */
function midpoint(range: string | null): number | null {
  if (!range) return null;
  const nums = range.replace(/,/g, "").match(/\d+(?:\.\d+)?/g)?.map(Number) ?? [];
  if (nums.length === 0) return null;
  if (nums.length === 1) return Math.round(nums[0]);
  return Math.round((nums[0] + nums[1]) / 2);
}

/**
 * remax.ca sits behind bot protection that trips after a burst of requests. It does not answer
 * with a clean error — it returns 202 (or 403 with no user-agent) carrying a ~2KB interstitial
 * instead of the listing. That is a success status wrapping a failure, so detect it explicitly:
 * otherwise every field parses as null and an empty listing gets scored as a real one.
 */
function assertRealListingPage(status: number, html: string, url: string): void {
  const host = (() => {
    try {
      return new URL(url).hostname;
    } catch {
      return "host";
    }
  })();

  if (status !== 200) {
    // 202 and 403 are the bot-challenge signatures on production remax.ca; other statuses are
    // ordinary failures and shouldn't be described as a challenge.
    const challenge = status === 202 || status === 403;
    throw new Error(
      challenge
        ? `${host} returned ${status} — bot challenge rather than the listing. Try again shortly, or use the cached snapshot.`
        : `${host} returned ${status} for ${url}`,
    );
  }
  if (!html.includes("RealEstateListing")) {
    throw new Error(
      `${host} returned ${html.length} bytes with no RealEstateListing JSON-LD. Either a bot challenge, ` +
        `or this environment does not emit schema.org markup — the extractor needs that block.`,
    );
  }
}

export async function scrapeListing(url: string): Promise<ListingFacts> {
  const res = await fetch(url, {
    headers: {
      "user-agent": UA,
      accept: "text/html,application/xhtml+xml",
      "accept-language": "en-CA,en;q=0.9",
    },
    redirect: "follow",
  });
  const html = await res.text();
  assertRealListingPage(res.status, html, url);

  const ld = extractJsonLd(html);
  const text = visibleText(html);

  const priceRaw = ld?.offers?.price;
  const price =
    typeof priceRaw === "number"
      ? priceRaw
      : typeof priceRaw === "string"
        ? Number.parseFloat(priceRaw.replace(/[^\d.]/g, "")) || null
        : null;

  // Photos live on itemOffered for remax.ca, but the spec allows them at the top level too.
  const images = ld?.offers?.itemOffered?.image ?? ld?.image ?? [];

  // "Living Area Range" first — "Living Area" is a prefix of it and would shadow the range form.
  const livingAreaText = pickAny(text, [
    ["Living Area Range", `${V.range}|${V.num}`],
    ["Above Grade Finished Area", V.num],
    ["Living Area", V.num],
    ["Square Footage", V.num],
  ]);

  // Match real embeds and tour URLs, never the words "virtual tour" — those appear in nav and
  // marketing boilerplate on every page, which would mark every listing as having video.
  //
  // The brand's own YouTube channel is linked in the site footer, so youtube.com alone is not
  // evidence of a listing video; only an embed or share URL counts.
  // Prefer the normalised square-feet field; fall back through dimensions, area, then acres.
  // The dimensions field is not always "A X B" — some boards put a single perimeter figure there,
  // which a strict A-X-B pattern rejects, reporting a populated lot size as missing.
  const lotSqFt = pickAny(text, [["Lot Size Square Feet", V.int]]);
  const lotSize =
    (lotSqFt ? `${lotSqFt} sq ft` : null) ??
    trimLabelBleed(
      pickAny(text, [
        ["Lot Size Dimensions", `${V.dims}|${V.num}`],
        ["Lot Size Area", V.numUnit],
        ["Lot Size Acres", `${V.num}`],
        ["Lot Size", V.numUnit],
      ]),
    );

  const hasVideo =
    /(?:youtube\.com\/embed|youtu\.be\/|player\.vimeo\.com|vimeo\.com\/\d|\.mp4\b|wistia\.)/i.test(html);

  // iGuide's public tour domain is youriguide.com — NOT iguide.io, which was a wrong guess that
  // silently reported real tours as absent. Vendor list is explicit; no loose "tour." pattern,
  // which would match unrelated hosts.
  const hasVirtualTour =
    /(?:youriguide\.com|iguide\.io|matterport\.com|my\.matterport|kuula\.co|eyespy360|zillow\.com\/view-3d|tourwizard|realvision|asteroom|cupix\.com)/i.test(
      html,
    );

  return {
    url,
    address: ld?.name ?? null,
    price,
    currency: ld?.offers?.priceCurrency ?? null,
    mlsId: ld?.identifier?.value ?? null,
    datePosted: ld?.datePosted ?? null,
    propertyType:
      trimLabelBleed(pick(text, "Property Type", "[A-Za-z]+(?: [A-Za-z]+)?")) ??
      ld?.offers?.itemOffered?.["@type"] ??
      null,
    description: ld?.description ?? null,
    images,

    bedrooms: toInt(
      pickAny(text, [
        ["Bedrooms Total", V.int],
        ["Total Bedrooms", V.int],
        ["Bedrooms", V.int],
      ]),
    ),
    bathrooms: toInt(
      pickAny(text, [
        ["Bathrooms Total", V.int],
        ["Total Bathrooms", V.int],
        ["Bathrooms Full", V.int],
      ]),
    ),
    livingAreaText,
    livingAreaSqft: midpoint(livingAreaText),
    lotSize,
    parking: toInt(
      pickAny(text, [
        ["Parking Total", V.int],
        ["Parking Spaces", V.int],
        ["Garage Spaces", V.int],
      ]),
    ),
    yearBuilt: toInt(pickAny(text, [["Year Built", "\\d{4}"]])),
    stories: toInt(
      pickAny(text, [
        ["Stories Total", V.int],
        ["Storeys Total", V.int],
        ["Stories", V.int],
      ]),
    ),

    hasVideo,
    hasVirtualTour,

    scrapedAt: new Date().toISOString(),
    fromCache: false,
  };
}
