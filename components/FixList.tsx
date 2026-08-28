"use client";

import { Paper, Typography } from "@mui/material";
import type { Fix } from "@/types";

/**
 * Ranked by simulated point impact, which is what turns a report into a tool — the agent works
 * top-down and stops when the score clears the boost threshold.
 *
 * Where visuals exist, each fix pairs a real screenshot of the listing region with a mockup of the
 * corrected state, so "add a video" points at a specific place on the page rather than an abstraction.
 */
export default function FixList({ fixes }: { fixes: Fix[] }) {
  if (fixes.length === 0) {
    return (
      <Paper className="p-6">
        <Typography variant="h2">Ranked fixes</Typography>
        <Typography variant="body2" color="text.secondary" className="mt-2">
          Nothing mechanical left to fix — this listing is complete on media and data.
        </Typography>
      </Paper>
    );
  }

  return (
    <Paper className="p-6">
      <Typography variant="h2">Ranked fixes</Typography>
      <Typography variant="body2" color="text.secondary" className="mt-1">
        Highest score impact first.
      </Typography>

      <ol className="mt-5 flex flex-col gap-8">
        {fixes.map((f, i) => (
          <li key={i} className="border-t border-[var(--color-line)] pt-5 first:border-t-0 first:pt-0">
            <div className="flex items-start gap-3">
              <span className="mt-0.5 shrink-0 rounded bg-[var(--color-good)] px-2.5 py-0.5 text-sm font-bold text-white rounded-full">
                +{f.points}
              </span>
              <div className="min-w-0">
                <div className="font-medium">{f.label}</div>
                <div className="mt-1 text-sm leading-relaxed text-[var(--color-muted)]">{f.detail}</div>
              </div>
            </div>

            {f.visuals && (f.visuals.before || f.visuals.after) && (
              <div className="mt-4 grid gap-4 md:grid-cols-2">
                <figure className="m-0">
                  <figcaption className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-[var(--color-bad)]">
                    Current · {f.visuals.regionTitle}
                  </figcaption>
                  {f.visuals.before ? (
                    <img
                      src={f.visuals.before}
                      alt={`Current state of the ${f.visuals.regionTitle.toLowerCase()}`}
                      className="w-full rounded border border-[var(--color-line)]"
                    />
                  ) : (
                    <div className="rounded border border-dashed border-[var(--color-line-strong)] p-6 text-center text-sm text-[var(--color-muted)]">
                      Region not captured
                    </div>
                  )}
                </figure>

                <figure className="m-0">
                  <figcaption className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-[var(--color-good)]">
                    Recommended
                  </figcaption>
                  {f.visuals.after ? (
                    <img
                      src={f.visuals.after}
                      alt={`Recommended state after applying: ${f.label}`}
                      className="w-full rounded border border-[var(--color-good)]"
                    />
                  ) : (
                    <div className="rounded border border-dashed border-[var(--color-line-strong)] p-6 text-center text-sm text-[var(--color-muted)]">
                      No mockup for this fix
                    </div>
                  )}
                </figure>
              </div>
            )}
          </li>
        ))}
      </ol>
    </Paper>
  );
}
