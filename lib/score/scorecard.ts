import type { DimensionScore, Scorecard, StageEvent, StageKey, StageStatus } from "@/types";
import { scrapeWithCache } from "@/lib/scrape/cache";
import { analyzeSpecificity } from "@/lib/claude/specificity";
import { reviewFairHousing } from "@/lib/claude/fairhousing";
import { rewriteDescription } from "@/lib/claude/rewrite";
import { hasCredentials } from "@/lib/claude/client";
import { attachVisuals } from "@/lib/visuals";
import { DIMENSION_LABELS, WEIGHTS, detectVertical } from "./rubric";
import {
  buildFixes,
  overallFrom,
  provisionalCopy,
  provisionalVertical,
  scoreData,
  scoreMedia,
} from "./deterministic";

export type Emit = (e: Omit<StageEvent, "type">) => void;

const noop: Emit = () => {};

const mark = (emit: Emit, key: StageKey, status: StageStatus, detail?: string) =>
  emit({ key, status, detail });

/**
 * Full pipeline. The deterministic half always runs; each model stage is independently fallible
 * and degrades to its provisional score rather than failing the request. A scorecard missing the
 * rewrite is still worth showing — one that 500s is not.
 *
 * `emit` reports each real step as it starts and finishes so the UI can show honest progress.
 */
export async function buildScorecard(
  url: string,
  withVisuals = false,
  emit: Emit = noop,
): Promise<Scorecard> {
  mark(emit, "fetch", "active");
  const facts = await scrapeWithCache(url);
  mark(
    emit,
    "fetch",
    "done",
    facts.fromCache ? "served from cached snapshot" : `${(facts.url.split("/").pop() ?? "").slice(0, 28)}…`,
  );

  mark(emit, "extract", "active");
  const vertical = detectVertical(facts);
  const degraded: string[] = [];
  mark(
    emit,
    "extract",
    "done",
    `${facts.images.length} photos, ${facts.description?.length ?? 0}-char description, ${vertical}`,
  );

  mark(emit, "score", "active");
  const media = scoreMedia(facts);
  const data = scoreData(facts, vertical);
  let copy = provisionalCopy(facts);
  let verticalDim = provisionalVertical(vertical);
  mark(emit, "score", "done", `media ${media.score}, data ${data.score}`);

  let violations: Scorecard["violations"] = [];
  let rewrite: Scorecard["rewrite"] = null;

  const skipModel = (why: string) => {
    for (const k of ["copy", "compliance", "rewrite"] as StageKey[]) mark(emit, k, "skipped", why);
    degraded.push(why);
  };

  if (!hasCredentials()) {
    skipModel("No ANTHROPIC_API_KEY — deterministic scoring only.");
  } else if (!facts.description) {
    skipModel("Listing has no description, so copy analysis was skipped.");
  } else {
    // Independent stages, so run them together — wall clock is one call, not three. Each reports
    // its own completion, so the checklist fills in as they land rather than all at once.
    for (const k of ["copy", "compliance", "rewrite"] as StageKey[]) mark(emit, k, "active");

    const specP = analyzeSpecificity(facts, vertical);
    const fairP = reviewFairHousing(facts, vertical);
    const rwP = rewriteDescription(facts, vertical);

    const [spec, fair, rw] = await Promise.allSettled([
      specP.then((v) => (mark(emit, "copy", "done", `copy scored ${Math.round(v.detail_density + v.feature_coverage + v.freedom_from_filler)}`), v)),
      fairP.then((v) => (mark(emit, "compliance", "done", `${v.violations.length} flagged`), v)),
      rwP.then((v) => (mark(emit, "rewrite", "done", `${v.improved.length} chars`), v)),
    ]);

    if (spec.status === "fulfilled") {
      const parts = [
        { label: "Concrete detail density", earned: spec.value.detail_density, max: 50 },
        { label: "Feature coverage", earned: spec.value.feature_coverage, max: 30 },
        { label: "Freedom from filler", earned: spec.value.freedom_from_filler, max: 20 },
      ];
      copy = {
        key: "copy",
        label: DIMENSION_LABELS.copy,
        score: Math.round(parts.reduce((n, p) => n + p.earned, 0)),
        weight: WEIGHTS.copy,
        notes: [
          spec.value.verdict,
          spec.value.filler_phrases.length
            ? `Filler: ${spec.value.filler_phrases.slice(0, 4).map((p) => `"${p}"`).join(", ")}`
            : "No generic filler detected",
          ...(spec.value.missing_topics.length
            ? [`Not covered: ${spec.value.missing_topics.slice(0, 4).join(", ")}`]
            : []),
        ],
        components: parts,
      };
      verticalDim = {
        key: "vertical",
        label: DIMENSION_LABELS.vertical,
        score: spec.value.vertical_fit,
        weight: WEIGHTS.vertical,
        notes: spec.value.vertical_gaps.length
          ? [`Graded on the ${vertical} rubric`, ...spec.value.vertical_gaps.slice(0, 3)]
          : [`Graded on the ${vertical} rubric — no vertical gaps found`],
        components: [{ label: `${vertical} rubric fit`, earned: spec.value.vertical_fit, max: 100 }],
      };
    } else {
      mark(emit, "copy", "failed", short(spec.reason));
      degraded.push(`Copy analysis failed — ${short(spec.reason)}`);
    }

    if (fair.status === "fulfilled") violations = fair.value.violations;
    else {
      mark(emit, "compliance", "failed", short(fair.reason));
      degraded.push(`Compliance review failed — ${short(fair.reason)}`);
    }

    if (rw.status === "fulfilled") rewrite = rw.value;
    else {
      mark(emit, "rewrite", "failed", short(rw.reason));
      degraded.push(`Rewrite failed — ${short(rw.reason)}`);
    }
  }

  const dimensions: DimensionScore[] = [media, copy, data, verticalDim];
  let fixes = buildFixes(facts, vertical, dimensions);

  // Opt-in: capturing regions launches a real browser and reloads the listing page, ~10s.
  if (withVisuals && fixes.length > 0) {
    try {
      fixes = await attachVisuals(url, facts, fixes, emit);
    } catch (e) {
      mark(emit, "capture", "failed", short(e));
      degraded.push(`Screenshots unavailable — ${short(e)}`);
    }
  } else {
    const why = fixes.length === 0 ? "no fixes to illustrate" : "screenshots not requested";
    mark(emit, "capture", "skipped", why);
    mark(emit, "mockups", "skipped", why);
  }

  return {
    facts,
    vertical,
    overall: overallFrom(dimensions),
    dimensions,
    fixes,
    violations,
    rewrite,
    degraded,
  };
}

function errText(e: unknown): string {
  return e instanceof Error ? e.message : String(e);
}

/**
 * A progress row gets a human sentence, not a raw API envelope.
 *
 * SDK errors stringify as `400 {"type":"error","error":{...}}`, which is unreadable in a one-line
 * status. Pull the message out and map the handful of failures an operator can actually act on.
 * The untruncated original still goes into `degraded`, so nothing is lost.
 */
function short(e: unknown): string {
  const raw = errText(e).replace(/\s+/g, " ");

  let message = raw;
  const brace = raw.indexOf("{");
  if (brace >= 0) {
    try {
      const parsed = JSON.parse(raw.slice(brace));
      message = parsed?.error?.message ?? parsed?.message ?? raw;
    } catch {
      // Not JSON after all — fall through with the raw text.
    }
  }

  if (/credit balance is too low/i.test(message)) return "Out of API credits";
  if (/invalid x-api-key|authentication|401/i.test(message)) return "API key rejected";
  if (/rate limit|429/i.test(message)) return "Rate limited — retry shortly";
  if (/overloaded|529/i.test(message)) return "API overloaded — retry shortly";
  if (/no parsable output/i.test(message)) return "Model returned unparsable output";

  return message.length > 70 ? `${message.slice(0, 70)}…` : message;
}
