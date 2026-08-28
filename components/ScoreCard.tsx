"use client";

import { Button, Chip, LinearProgress, Paper, Typography } from "@mui/material";
import type { Scorecard } from "@/types";

export function scoreColor(n: number): "success" | "warning" | "error" {
  return n >= 80 ? "success" : n >= 60 ? "warning" : "error";
}

/** The Boosted Listings framing: the score exists to answer one question. */
function boostVerdict(n: number): { label: string; color: "success" | "warning" | "error" } {
  if (n >= 80) return { label: "Ready to boost", color: "success" };
  if (n >= 60) return { label: "Boost with caution — fix the top items first", color: "warning" };
  return { label: "Not ready to boost", color: "error" };
}

/* Static map — Tailwind scans source for literal class names, so these cannot be built at runtime. */
const SCORE_TEXT = {
  success: "text-[var(--color-good)]",
  warning: "text-[var(--color-warn)]",
  error: "text-[var(--color-bad)]",
} as const;

export default function ScoreCard({ sc, onOpenGuide }: { sc: Scorecard; onOpenGuide?: () => void }) {
  const verdict = boostVerdict(sc.overall);

  return (
    <Paper className="p-6">
      <div className="flex items-start justify-between gap-6">
        <div className="min-w-0 flex-1">
          <Typography variant="h1" className="truncate">
            {sc.facts.address ?? "Unknown address"}
          </Typography>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <Chip size="small" label={sc.vertical} className="capitalize" />
            {sc.facts.price !== null && (
              <Chip size="small" variant="outlined" label={`$${sc.facts.price.toLocaleString("en-CA")}`} />
            )}
            {sc.facts.mlsId && <Chip size="small" variant="outlined" label={`MLS ${sc.facts.mlsId}`} />}
            {sc.facts.fromCache && <Chip size="small" color="warning" variant="outlined" label="cached" />}
          </div>
        </div>

        <div className="shrink-0 text-right">
          <div className={`text-6xl font-bold leading-none ${SCORE_TEXT[verdict.color]}`}>
            {sc.overall}
          </div>
          <Typography variant="caption" color="text.secondary">
            out of 100
          </Typography>
        </div>
      </div>

      <div className="mt-5 flex flex-wrap items-center gap-3">
        <Chip label={verdict.label} color={verdict.color} className="font-semibold" />
        {onOpenGuide && (
          <Button size="small" variant="text" onClick={onOpenGuide} className="px-2">
            What earns 100?
          </Button>
        )}
      </div>

      <div className="mt-6 flex flex-col gap-4">
        {sc.dimensions.map((d) => (
          <div key={d.key}>
            <div className="flex items-baseline justify-between gap-4">
              <Typography variant="h2">{d.label}</Typography>
              <Typography variant="body2" color="text.secondary">
                {d.score}
                <span className="ml-2 opacity-60">{Math.round(d.weight * 100)}% of total</span>
              </Typography>
            </div>
            <LinearProgress
              variant="determinate"
              value={d.score}
              color={scoreColor(d.score)}
              className="mt-1.5 h-2 rounded"
            />
            {/* Each component's share of the 100-point total is max x dimension weight, so these
                figures always add back up to the dimension's own percentage. */}
            <ul className="mt-2 flex flex-col gap-1">
              {d.components.map((c, i) => {
                const earnedPts = c.earned * d.weight;
                const maxPts = c.max * d.weight;
                const full = earnedPts >= maxPts - 0.05;
                return (
                  <li key={i} className="flex items-baseline justify-between gap-3 text-sm">
                    <span className={full ? "text-[var(--color-ink)]" : "text-[var(--color-muted)]"}>
                      {full ? "\u2713" : "\u25cb"} {c.label}
                    </span>
                    <span className="shrink-0 font-mono text-xs tabular-nums text-[var(--color-muted)]">
                      <span className={full ? "text-[var(--color-good)]" : "text-[var(--color-bad)]"}>
                        {earnedPts.toFixed(1)}
                      </span>
                      {" / "}
                      {maxPts.toFixed(1)} pts
                    </span>
                  </li>
                );
              })}
            </ul>

            {d.notes.length > 0 && (
              <ul className="mt-2 flex flex-col gap-1 border-l-2 border-[var(--color-line)] pl-3">
                {d.notes.map((n, i) => (
                  <li key={i} className="text-sm text-[var(--color-muted)]">
                    {n}
                  </li>
                ))}
              </ul>
            )}
          </div>
        ))}
      </div>
    </Paper>
  );
}
