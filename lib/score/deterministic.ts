import type { DimensionComponent, DimensionScore, Fix, ListingFacts, Vertical } from "@/types";
import {
  DIMENSION_LABELS,
  FIELD_LABELS,
  FIELD_WHY,
  PHOTO_FLOOR,
  PHOTO_TARGET,
  REQUIRED_FIELDS,
  WEIGHTS,
} from "./rubric";

/**
 * Media and data are scored here with no model involved: they are counting problems, so an LLM
 * would only add latency and a chance of being wrong. This also means the app still produces a
 * real scorecard when the API key is missing or the model call fails.
 */

const clamp = (n: number) => Math.max(0, Math.min(100, n));

/** Photos 60, video 25, virtual tour 15. Photo count ramps from the floor to the target. */
export const MEDIA_MAX = { photos: 60, video: 25, tour: 15 } as const;

export function scoreMedia(facts: ListingFacts): DimensionScore {
  const n = facts.images.length;
  const photoPts =
    n >= PHOTO_TARGET
      ? MEDIA_MAX.photos
      : n <= 0
        ? 0
        : Math.round((Math.min(n, PHOTO_TARGET) / PHOTO_TARGET) * MEDIA_MAX.photos);
  const videoPts = facts.hasVideo ? MEDIA_MAX.video : 0;
  const tourPts = facts.hasVirtualTour ? MEDIA_MAX.tour : 0;

  const notes: string[] = [];
  if (n < PHOTO_FLOOR) notes.push(`Only ${n} photo${n === 1 ? "" : "s"} — below the point where buyers engage`);
  if (!facts.hasVideo) notes.push("No video — Infinite Creator would fill this gap");

  return {
    key: "media",
    label: DIMENSION_LABELS.media,
    score: clamp(photoPts + videoPts + tourPts),
    weight: WEIGHTS.media,
    notes,
    components: [
      {
        label: n >= PHOTO_TARGET ? `Photos (${n})` : `Photos (${n} of ${PHOTO_TARGET})`,
        earned: photoPts,
        max: MEDIA_MAX.photos,
      },
      { label: "Video", earned: videoPts, max: MEDIA_MAX.video },
      { label: "3D / virtual tour", earned: tourPts, max: MEDIA_MAX.tour },
    ],
  };
}

export function scoreData(facts: ListingFacts, vertical: Vertical): DimensionScore {
  const required = REQUIRED_FIELDS[vertical];
  const missing = required.filter((f) => facts[f] === null || facts[f] === "");
  const present = required.length - missing.length;

  // Every expected field carries the same weight — none is more "required" than another.
  const per = 100 / required.length;
  const components: DimensionComponent[] = required.map((f) => {
    const has = facts[f] !== null && facts[f] !== "";
    return { label: FIELD_LABELS[f] ?? String(f), earned: has ? per : 0, max: per };
  });

  return {
    key: "data",
    label: DIMENSION_LABELS.data,
    score: clamp(Math.round((present / required.length) * 100)),
    weight: WEIGHTS.data,
    notes: missing.length
      ? [`Missing: ${missing.map((f) => FIELD_LABELS[f] ?? String(f)).join(", ")}`]
      : ["All expected fields present"],
    components,
  };
}

/** How the copy dimension divides internally; the model returns a sub-score for each. */
export const COPY_MAX = [
  { key: "detail", label: "Concrete detail density", max: 50 },
  { key: "coverage", label: "Feature coverage", max: 30 },
  { key: "filler", label: "Freedom from filler", max: 20 },
] as const;

/**
 * Provisional copy score from length alone, used only until the model returns a real
 * specificity judgement. Length is a weak proxy — that is precisely why the model call exists.
 */
export function provisionalCopy(facts: ListingFacts): DimensionScore {
  const len = facts.description?.length ?? 0;
  const score = len === 0 ? 0 : clamp(Math.round((Math.min(len, 1200) / 1200) * 70));
  return {
    key: "copy",
    label: DIMENSION_LABELS.copy,
    score,
    weight: WEIGHTS.copy,
    notes: [len === 0 ? "No description" : `${len} characters — awaiting specificity analysis`],
    components: COPY_MAX.map((c) => ({ label: c.label, earned: (score / 100) * c.max, max: c.max })),
  };
}

export function provisionalVertical(vertical: Vertical): DimensionScore {
  return {
    key: "vertical",
    label: DIMENSION_LABELS.vertical,
    score: 50,
    weight: WEIGHTS.vertical,
    notes: [`Graded on the ${vertical} rubric — awaiting analysis`],
    components: [{ label: `${vertical} rubric fit`, earned: 50, max: 100 }],
  };
}

export function overallFrom(dimensions: DimensionScore[]): number {
  return Math.round(dimensions.reduce((sum, d) => sum + d.score * d.weight, 0));
}

/**
 * Point deltas are simulated, not guessed: apply the fix to a copy of the facts, rescore, and
 * take the difference. That keeps the fix list honest and automatically consistent with the weights.
 */
export function buildFixes(
  facts: ListingFacts,
  vertical: Vertical,
  dimensions: DimensionScore[],
): Fix[] {
  const base = overallFrom(dimensions);
  const others = dimensions.filter((d) => d.key !== "media" && d.key !== "data");

  const rescore = (mutated: ListingFacts) =>
    overallFrom([scoreMedia(mutated), scoreData(mutated, vertical), ...others]);

  // `detail` receives the simulated point value so the copy can state what the fix is worth
  // without that number being maintained separately from the scoring maths.
  const candidates: {
    label: string;
    dimension: Fix["dimension"];
    detail: (points: number) => string;
    mutate: (f: ListingFacts) => ListingFacts;
  }[] = [];

  const n = facts.images.length;
  if (n < PHOTO_TARGET) {
    const need = PHOTO_TARGET - n;
    candidates.push({
      label: `Add ${need} more photo${need === 1 ? "" : "s"}`,
      dimension: "media",
      detail: (pts) =>
        `This listing has ${n} photo${n === 1 ? "" : "s"}; coverage stops earning at ${PHOTO_TARGET}. ` +
        `Closing that gap is worth ${pts} point${pts === 1 ? "" : "s"}. ` +
        `Buyers scanning the search results carousel judge a listing on the first few frames, and a thin ` +
        `gallery reads as a listing the agent didn't invest in. Cover kitchen, primary bath, main living ` +
        `space, and exterior first — those are the shots buyers look for before anything else.`,
      mutate: (f) => ({ ...f, images: [...f.images, ...Array(need).fill("")] }),
    });
  }
  if (!facts.hasVideo) {
    candidates.push({
      label: "Add an Infinite Creator video",
      dimension: "media",
      detail: (pts) =>
        `No video is attached to this listing. Video carries ${(MEDIA_MAX.video * WEIGHTS.media).toFixed(1)} of ` +
        `the ${(100 * WEIGHTS.media).toFixed(0)} media points — the heaviest single media signal in the score — ` +
        `so adding one moves the overall by ${pts}. ` +
        `Infinite Creator builds the video from the ${n} photo${n === 1 ? "" : "s"} already on this listing, ` +
        `so there is no reshoot, no site visit, and no new asset to commission — which usually makes ` +
        `this the cheapest point on the board to buy.`,
      mutate: (f) => ({ ...f, hasVideo: true }),
    });
  }
  if (!facts.hasVirtualTour) {
    candidates.push({
      label: "Add a 3D or virtual tour",
      dimension: "media",
      detail: (pts) =>
        `No 3D or virtual tour detected, worth ${pts} point${pts === 1 ? "" : "s"}. ` +
        `A tour is what keeps out-of-town and relocating buyers on the page instead of deferring to a ` +
        `showing they may never book, and it lets serious buyers self-qualify on layout before they ` +
        `call. Matterport or iGuide both register here.`,
      mutate: (f) => ({ ...f, hasVirtualTour: true }),
    });
  }

  for (const field of REQUIRED_FIELDS[vertical]) {
    if (facts[field] === null || facts[field] === "") {
      const label = FIELD_LABELS[field] ?? String(field);
      candidates.push({
        label: `Fill in ${label}`,
        dimension: "data",
        // The fix label already names the field, so the detail leads with the consequence instead.
        detail: (pts) =>
          `Blank on this listing — worth ${pts} point${pts === 1 ? "" : "s"}. ` +
          `${FIELD_WHY[field] ?? "Buyers use this field to compare listings, and a blank reads as an incomplete record."}`,
        mutate: (f) => ({ ...f, [field]: 1 }) as ListingFacts,
      });
    }
  }

  return candidates
    .map(({ mutate, detail, ...rest }) => {
      const points = rescore(mutate(facts)) - base;
      return { ...rest, points, detail: detail(points) };
    })
    .filter((f) => f.points > 0)
    .sort((a, b) => b.points - a.points);
}
