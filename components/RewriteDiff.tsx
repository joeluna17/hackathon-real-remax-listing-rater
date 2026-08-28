"use client";

import { Paper, Typography } from "@mui/material";
import type { Rewrite } from "@/types";

export default function RewriteDiff({ rewrite }: { rewrite: Rewrite }) {
  return (
    <Paper className="p-6">
      <Typography variant="h2">Rewritten description</Typography>
      <Typography variant="body2" color="text.secondary" className="mt-1">
        {rewrite.rationale}
      </Typography>

      <div className="mt-4 grid gap-4 md:grid-cols-2">
        <div>
          <div className="mb-2 text-xs font-semibold uppercase tracking-wide text-[var(--color-muted)]">
            Original
          </div>
          <p className="whitespace-pre-wrap rounded bg-[var(--color-canvas)] p-3 text-sm leading-relaxed">
            {rewrite.original || "(none)"}
          </p>
        </div>
        <div>
          <div className="mb-2 text-xs font-semibold uppercase tracking-wide text-[var(--color-good)]">
            Rewritten · {rewrite.voice} voice
          </div>
          <p className="whitespace-pre-wrap rounded border border-[var(--color-good)] bg-white p-3 text-sm leading-relaxed">
            {rewrite.improved}
          </p>
        </div>
      </div>
    </Paper>
  );
}
