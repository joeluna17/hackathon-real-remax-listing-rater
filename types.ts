export type Vertical = "residential" | "luxury" | "commercial";

/** Everything we can pull off a listing page, before any scoring happens. */
export interface ListingFacts {
  url: string;
  address: string | null;
  price: number | null;
  currency: string | null;
  mlsId: string | null;
  datePosted: string | null;
  propertyType: string | null;
  description: string | null;
  images: string[];

  // From the MLS spec table. Any of these can be null — listings are routinely incomplete,
  // and that incompleteness is exactly what the data dimension scores.
  bedrooms: number | null;
  bathrooms: number | null;
  livingAreaText: string | null;
  livingAreaSqft: number | null;
  lotSize: string | null;
  parking: number | null;
  yearBuilt: number | null;
  stories: number | null;

  hasVideo: boolean;
  hasVirtualTour: boolean;

  scrapedAt: string;
  fromCache: boolean;
}

export type DimensionKey = "media" | "copy" | "data" | "vertical";

/**
 * One scored input inside a dimension. `max` is its ceiling on the dimension's 0-100 scale;
 * `earned` is what this listing actually got. Multiplying either by the dimension weight gives
 * its share of the overall score, which is what makes the weighting legible to an agent.
 */
export interface DimensionComponent {
  label: string;
  earned: number;
  max: number;
}

export interface DimensionScore {
  key: DimensionKey;
  label: string;
  score: number; // 0-100 within the dimension
  weight: number; // fraction of overall
  notes: string[];
  components: DimensionComponent[];
}

/** A ranked, actionable improvement with its point value. */
/** Before/after imagery for one fix. `before` is a real screenshot; `after` is a labelled mockup. */
export interface FixVisuals {
  before: string | null;
  after: string | null;
  regionTitle: string;
}

export interface Fix {
  label: string;
  points: number;
  dimension: DimensionKey;
  /** Written against the listing's real numbers, including what this fix is worth. */
  detail: string;
  visuals?: FixVisuals;
}

export interface Violation {
  phrase: string;
  category: string;
  why: string;
  suggestion: string;
  severity: "high" | "medium" | "low";
}

export interface Rewrite {
  original: string;
  improved: string;
  voice: Vertical;
  rationale: string;
}

export interface Scorecard {
  facts: ListingFacts;
  vertical: Vertical;
  overall: number;
  dimensions: DimensionScore[];
  fixes: Fix[];
  violations: Violation[];
  rewrite: Rewrite | null;
  /** Set when an LLM stage failed — the deterministic score still stands. */
  degraded: string[];
}

/* ---------------------------------------------------------------------------
 * Streaming progress
 *
 * A scored listing with screenshots takes ~17s. Rather than spin a button for that long, the
 * route streams NDJSON: one `stage` event per step as it starts and finishes, then a single
 * `result`. Every stage reported is a real step that actually ran — nothing is on a timer.
 * ------------------------------------------------------------------------- */

export type StageKey =
  | "fetch"
  | "extract"
  | "score"
  | "copy"
  | "compliance"
  | "rewrite"
  | "capture"
  | "mockups";

export type StageStatus = "pending" | "active" | "done" | "skipped" | "failed";

export interface StageEvent {
  type: "stage";
  key: StageKey;
  status: StageStatus;
  /** Short factual note, e.g. "46 photos, 1,622-char description". */
  detail?: string;
}

export interface ResultEvent {
  type: "result";
  scorecard: Scorecard;
}

export interface ErrorEvent {
  type: "error";
  error: string;
}

export type ProgressEvent = StageEvent | ResultEvent | ErrorEvent;

/** Rendered as a checklist up front so the user can see the whole shape of the work. */
export const STAGES: { key: StageKey; label: string }[] = [
  { key: "fetch", label: "Fetching listing page" },
  { key: "extract", label: "Reading JSON-LD and MLS fields" },
  { key: "score", label: "Scoring media and data" },
  { key: "copy", label: "Analysing copy specificity" },
  { key: "compliance", label: "Reviewing for discriminatory language" },
  { key: "rewrite", label: "Rewriting the description" },
  { key: "capture", label: "Capturing listing screenshots" },
  { key: "mockups", label: "Rendering recommended states" },
];
