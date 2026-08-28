import type { Fix, ListingFacts, StageEvent } from "@/types";
import { FIELD_SECTION, REGION_TITLES, captureRegions, type RegionRequest } from "./capture";
import { mockupFor, renderMockup } from "./mockup";

const FIELD_BY_LABEL: Record<string, keyof ListingFacts> = {
  "bedroom count": "bedrooms",
  "bathroom count": "bathrooms",
  "square footage": "livingAreaSqft",
  "lot size": "lotSize",
  parking: "parking",
  "year built": "yearBuilt",
  storeys: "stories",
};

function slugFor(url: string): string {
  return (url.split("?")[0].replace(/\/$/, "").split("/").pop() ?? "listing")
    .replace(/[^a-z0-9-]/gi, "_")
    .slice(0, 80);
}

/**
 * Attach a before/after pair to each fix.
 *
 * `before` is one real screenshot of the listing region the fix concerns — all of them captured in
 * a single browser session, since loading the page is the expensive part. `after` is a rendered
 * mockup of the corrected state, always banner-labelled so it can't be mistaken for the live page.
 *
 * Every step degrades to null rather than throwing: an image is a nice-to-have, and a scorecard
 * without pictures still does its job.
 */
export async function attachVisuals(
  url: string,
  facts: ListingFacts,
  fixes: Fix[],
  emit: (e: Omit<StageEvent, "type">) => void = () => {},
): Promise<Fix[]> {
  const slug = slugFor(url);

  // Work out which regions are needed, deduplicated — several fixes can share one screenshot.
  const requests: RegionRequest[] = [];
  const regionIdFor = new Map<string, string>();

  for (const fix of fixes) {
    if (fix.dimension === "media") {
      regionIdFor.set(fix.label, "gallery");
      if (!requests.some((r) => r.key === "gallery")) requests.push({ key: "gallery" });
    } else if (fix.dimension === "data") {
      const field = FIELD_BY_LABEL[fix.label.replace(/^Fill in /, "")];
      const section = field ? FIELD_SECTION[field] : undefined;
      if (!section || !field) continue;
      const id = `details-${field}`;
      regionIdFor.set(fix.label, id);
      if (!requests.some((r) => r.variant === field)) {
        requests.push({ key: "details", expand: section, variant: field });
      }
    }
  }

  emit({ key: "capture", status: "active", detail: `${requests.length} region${requests.length === 1 ? "" : "s"}` });
  const shots = await captureRegions(url, requests).catch(() => ({}) as Record<string, string>);
  const captured = Object.keys(shots).length;
  emit({
    key: "capture",
    status: captured ? "done" : "failed",
    detail: captured ? `${captured} captured` : "page could not be loaded",
  });

  emit({ key: "mockups", status: "active" });
  const withVisuals = await Promise.all(
    fixes.map(async (fix) => {
      const regionId = regionIdFor.get(fix.label);
      const before = regionId ? (shots[regionId] ?? null) : null;

      let after: string | null = null;
      const spec = mockupFor(fix, facts, slug);
      if (spec) after = await renderMockup(spec).catch(() => null);

      if (!before && !after) return fix;
      return {
        ...fix,
        visuals: {
          before,
          after,
          regionTitle: fix.dimension === "media" ? REGION_TITLES.gallery : REGION_TITLES.details,
        },
      };
    }),
  );

  const rendered = withVisuals.filter((f) => f.visuals?.after).length;
  emit({ key: "mockups", status: "done", detail: `${rendered} rendered` });
  return withVisuals;
}
