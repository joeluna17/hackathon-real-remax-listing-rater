"use client";

import { useState } from "react";
import {
  Alert,
  Button,
  Checkbox,
  CircularProgress,
  FormControlLabel,
  Paper,
  TextField,
  Typography,
} from "@mui/material";
import ScoreCard from "@/components/ScoreCard";
import FixList from "@/components/FixList";
import FairHousingFlags from "@/components/FairHousingFlags";
import RewriteDiff from "@/components/RewriteDiff";
import ScoreProgress from "@/components/ScoreProgress";
import RubricModal from "@/components/RubricModal";
import type { ProgressEvent, Scorecard, StageEvent, StageKey } from "@/types";

const SAMPLE =
  "https://www.remax.ca/on/toronto-south-riverdale-real-estate/76-pape-avenue-wp_idm73000004-30207041-lst";

export default function Home() {
  const [url, setUrl] = useState(SAMPLE);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sc, setSc] = useState<Scorecard | null>(null);
  const [withVisuals, setWithVisuals] = useState(true);
  const [stages, setStages] = useState<Partial<Record<StageKey, StageEvent>>>({});
  const [startedAt, setStartedAt] = useState(0);
  const [guideOpen, setGuideOpen] = useState(false);

  /**
   * Reads the NDJSON stream line by line so the checklist updates as each real step lands,
   * rather than waiting ~17s for one buffered response.
   */
  async function score() {
    setLoading(true);
    setError(null);
    setSc(null);
    setStages({});
    setStartedAt(Date.now());

    try {
      const res = await fetch("/api/score", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ url, withVisuals }),
      });

      // Validation failures come back as ordinary JSON, not a stream.
      if (!res.ok || !res.body) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error ?? `Request failed (${res.status})`);
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";

      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });

        // Keep the trailing partial line in the buffer until its newline arrives.
        const lines = buffer.split("\n");
        buffer = lines.pop() ?? "";

        for (const line of lines) {
          if (!line.trim()) continue;
          let ev: ProgressEvent;
          try {
            ev = JSON.parse(line);
          } catch {
            continue;
          }
          if (ev.type === "stage") setStages((prev) => ({ ...prev, [ev.key]: ev }));
          else if (ev.type === "result") setSc(ev.scorecard);
          else if (ev.type === "error") throw new Error(ev.error);
        }
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong");
      setSc(null);
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="mx-auto flex max-w-4xl flex-col gap-6 p-6 md:p-10">
      <header className="flex items-start justify-between gap-4">
        <div>
          <Typography variant="h1">Listing Quality Scorer</Typography>
          <Typography variant="body2" color="text.secondary" className="mt-1">
            Pre-flight check for Boosted Listings — score a listing before you spend on promoting it.
          </Typography>
        </div>
        <Button variant="outlined" onClick={() => setGuideOpen(true)} className="shrink-0">
          Scoring guide
        </Button>
      </header>

      <RubricModal open={guideOpen} onClose={() => setGuideOpen(false)} />

      <Paper className="p-4">
        <form
          className="flex flex-col gap-3 sm:flex-row"
          onSubmit={(e) => {
            e.preventDefault();
            if (!loading) score();
          }}
        >
          <TextField
            fullWidth
            size="small"
            label="Listing URL"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            disabled={loading}
          />
          <Button type="submit" variant="contained" disabled={loading || !url} className="sm:w-40">
            {loading ? <CircularProgress size={22} color="inherit" /> : "Score listing"}
          </Button>
        </form>

        <FormControlLabel
          className="mt-1"
          control={
            <Checkbox
              size="small"
              checked={withVisuals}
              onChange={(e) => setWithVisuals(e.target.checked)}
              disabled={loading}
            />
          }
          label={
            <span className="text-sm text-[var(--color-muted)]">
              Capture before/after screenshots (adds ~10s — loads the listing in a real browser)
            </span>
          }
        />
      </Paper>

      {loading && <ScoreProgress stages={stages} startedAt={startedAt} />}

      {error && <Alert severity="error">{error}</Alert>}

      {sc && (
        <>
          {sc.degraded.length > 0 && (
            <Alert severity="warning">
              <div className="font-medium">Partial results</div>
              <ul className="mt-1 list-inside list-disc text-sm">
                {sc.degraded.map((d, i) => (
                  <li key={i}>{d}</li>
                ))}
              </ul>
            </Alert>
          )}
          <ScoreCard sc={sc} onOpenGuide={() => setGuideOpen(true)} />
          <FixList fixes={sc.fixes} />
          <FairHousingFlags violations={sc.violations} />
          {sc.rewrite && <RewriteDiff rewrite={sc.rewrite} />}
        </>
      )}
    </main>
  );
}
