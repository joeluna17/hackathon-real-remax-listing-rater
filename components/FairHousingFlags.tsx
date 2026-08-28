"use client";

import { Alert, Chip, Paper, Typography } from "@mui/material";
import type { Violation } from "@/types";

const SEVERITY_COLOR = { high: "error", medium: "warning", low: "default" } as const;

/**
 * Tuned for recall, so false positives are expected and cheap to dismiss. The disclaimer is not
 * boilerplate — this surfaces risky phrasing for a human to judge, it does not clear copy legally.
 */
export default function FairHousingFlags({ violations }: { violations: Violation[] }) {
  return (
    <Paper className="p-6">
      <div className="flex items-baseline justify-between gap-3">
        <Typography variant="h2">Discriminatory-language review</Typography>
        <Chip
          size="small"
          color={violations.length ? "error" : "success"}
          label={violations.length ? `${violations.length} flagged` : "clean"}
        />
      </div>

      {violations.length === 0 ? (
        <Typography variant="body2" color="text.secondary" className="mt-3">
          No steering language detected in this description.
        </Typography>
      ) : (
        <div className="mt-4 flex flex-col gap-4">
          {violations.map((v, i) => (
            <div key={i} className="rounded border border-[var(--color-line)] p-3">
              <div className="flex flex-wrap items-center gap-2">
                <Chip size="small" color={SEVERITY_COLOR[v.severity]} label={v.severity} />
                <Chip size="small" variant="outlined" label={v.category} />
              </div>
              <blockquote className="mt-2 border-l-2 border-[var(--color-bad)] pl-3 italic">
                “{v.phrase}”
              </blockquote>
              <p className="mt-2 text-sm text-[var(--color-muted)]">{v.why}</p>
              <p className="mt-2 text-sm">
                <span className="font-medium">Instead: </span>
                {v.suggestion}
              </p>
            </div>
          ))}
        </div>
      )}

      <Alert severity="info" className="mt-4">
        A drafting aid, not legal review. Flags phrasing for a human to judge under the applicable
        federal and provincial human rights codes.
      </Alert>
    </Paper>
  );
}
