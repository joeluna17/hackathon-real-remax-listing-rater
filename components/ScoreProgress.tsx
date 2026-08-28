"use client";

import { useEffect, useState } from "react";
import { CircularProgress, LinearProgress, Paper, Typography } from "@mui/material";
import { STAGES, type StageEvent, type StageKey, type StageStatus } from "@/types";

/**
 * Live checklist driven by the NDJSON stream from /api/score.
 *
 * Every row corresponds to a real step the server reported — no timed animation standing in for
 * work. Stages that genuinely didn't run (no API key, no fixes to illustrate) show as skipped
 * with the reason, which is more useful than hiding them.
 */

const ICON: Record<StageStatus, string> = {
  pending: "○",
  active: "",
  done: "✓",
  skipped: "–",
  failed: "✕",
};

const COLOR: Record<StageStatus, string> = {
  pending: "text-[var(--color-muted)] opacity-50",
  active: "text-[var(--color-ink)]",
  done: "text-[var(--color-good)]",
  skipped: "text-[var(--color-muted)]",
  failed: "text-[var(--color-bad)]",
};

export default function ScoreProgress({
  stages,
  startedAt,
}: {
  stages: Partial<Record<StageKey, StageEvent>>;
  startedAt: number;
}) {
  const [elapsed, setElapsed] = useState(0);

  useEffect(() => {
    const t = setInterval(() => setElapsed((Date.now() - startedAt) / 1000), 100);
    return () => clearInterval(t);
  }, [startedAt]);

  const settled = STAGES.filter((s) => {
    const st = stages[s.key]?.status;
    return st === "done" || st === "skipped" || st === "failed";
  }).length;
  const pct = Math.round((settled / STAGES.length) * 100);

  return (
    <Paper className="p-6">
      <div className="flex items-baseline justify-between gap-4">
        <Typography variant="h2">Scoring listing…</Typography>
        <Typography variant="body2" color="text.secondary" className="tabular-nums">
          {elapsed.toFixed(1)}s
        </Typography>
      </div>

      <LinearProgress variant="determinate" value={pct} className="mt-3 h-1.5 rounded" />

      <ul className="mt-5 flex flex-col gap-2.5">
        {STAGES.map(({ key, label }) => {
          const ev = stages[key];
          const status: StageStatus = ev?.status ?? "pending";
          return (
            <li key={key} className="flex items-baseline gap-3 text-sm leading-6">
              <span className={`w-4 shrink-0 text-center ${COLOR[status]}`}>
                {status === "active" ? (
                  <CircularProgress size={13} thickness={5.5} />
                ) : (
                  ICON[status]
                )}
              </span>
              <span className={`shrink-0 ${status === "pending" ? "opacity-50" : ""}`}>{label}</span>
              {ev?.detail && (
                <span
                  className={`ml-auto truncate pl-4 text-right text-xs ${
                    status === "failed" ? "text-[var(--color-bad)]" : "text-[var(--color-muted)]"
                  }`}
                  title={ev.detail}
                >
                  {ev.detail}
                </span>
              )}
            </li>
          );
        })}
      </ul>
    </Paper>
  );
}
