"use client";

import { useState } from "react";
import {
  Chip,
  Dialog,
  DialogContent,
  DialogTitle,
  IconButton,
  Tab,
  Tabs,
  Typography,
} from "@mui/material";
import type { Vertical } from "@/types";
import {
  DIMENSION_LABELS,
  FIELD_LABELS,
  LUXURY_PRICE_CAD,
  PHOTO_TARGET,
  REQUIRED_FIELDS,
  VERTICAL_COPY_GUIDANCE,
  WEIGHTS,
} from "@/lib/score/rubric";
import { COPY_MAX, MEDIA_MAX } from "@/lib/score/deterministic";

/**
 * The scoring guide, shown to agents as "what a 100 looks like".
 *
 * Every number here is derived from the same constants the scorer uses — weights, photo target,
 * required-field lists, sub-score maxima. Retuning a weight updates this guide automatically.
 * Nothing is transcribed by hand, because a guide that quietly disagrees with the score is worse
 * than no guide.
 */

const VERTICALS: Vertical[] = ["residential", "luxury", "commercial"];

/** Points a component contributes to the 100-point total. */
const pts = (max: number, weight: number) => (max * weight).toFixed(1);

function Section({
  title,
  weight,
  children,
}: {
  title: string;
  /** null for sections that are reported but not scored — rendering "0 pts" reads as a penalty. */
  weight: number | null;
  children: React.ReactNode;
}) {
  return (
    <section className="border-t border-[var(--color-line)] pt-5 first:border-t-0 first:pt-0">
      <div className="flex items-baseline justify-between gap-3">
        <Typography variant="h2">{title}</Typography>
        <span className="shrink-0 text-sm font-semibold text-[var(--color-muted)]">
          {weight === null ? "not scored" : `${Math.round(weight * 100)} pts`}
        </span>
      </div>
      <div className="mt-3 flex flex-col gap-3">{children}</div>
    </section>
  );
}

function Row({ label, points, children }: { label: string; points: string; children: React.ReactNode }) {
  return (
    <div className="flex items-start gap-3">
      <span className="mt-0.5 shrink-0 rounded-full bg-[var(--color-good)] px-2.5 py-0.5 font-mono text-xs font-bold tabular-nums text-white">
        {points}
      </span>
      <div className="min-w-0">
        <div className="text-sm font-semibold">{label}</div>
        <div className="mt-0.5 text-sm leading-relaxed text-[var(--color-muted)]">{children}</div>
      </div>
    </div>
  );
}

export default function RubricModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [vertical, setVertical] = useState<Vertical>("residential");
  const fields = REQUIRED_FIELDS[vertical];
  const perField = 100 / fields.length;

  return (
    <Dialog open={open} onClose={onClose} maxWidth="md" fullWidth scroll="paper">
      <DialogTitle className="flex items-start justify-between gap-4 pb-2">
        <div>
          <div className="text-xl font-bold tracking-tight">What a 100 looks like</div>
          <Typography variant="body2" color="text.secondary" className="mt-1 font-normal">
            A listing scoring 80 or above is ready to boost. Below 60, promoting it spends budget on
            a page that will not convert.
          </Typography>
        </div>
        <IconButton onClick={onClose} size="small" aria-label="Close scoring guide">
          ✕
        </IconButton>
      </DialogTitle>

      <Tabs
        value={vertical}
        onChange={(_, v) => setVertical(v)}
        className="border-b border-[var(--color-line)] px-6"
      >
        {VERTICALS.map((v) => (
          <Tab key={v} value={v} label={v} className="capitalize" />
        ))}
      </Tabs>

      <DialogContent className="flex flex-col gap-6">
        <Section title={DIMENSION_LABELS.media} weight={WEIGHTS.media}>
          <Row label={`At least ${PHOTO_TARGET} photos`} points={pts(MEDIA_MAX.photos, WEIGHTS.media)}>
            Points scale up to {PHOTO_TARGET}; beyond that they stop accruing. Cover kitchen,
            primary bathroom, main living space and exterior before adding more of anything else —
            those are the four buyers look for first. Below 10 photos a listing reads as one the
            agent did not invest in.
          </Row>
          <Row label="A listing video" points={pts(MEDIA_MAX.video, WEIGHTS.media)}>
            The heaviest single media signal. Infinite Creator builds one from the photos already on
            the listing, so there is no reshoot and no site visit — usually the cheapest points
            available.
          </Row>
          <Row label="A 3D or virtual tour" points={pts(MEDIA_MAX.tour, WEIGHTS.media)}>
            Matterport, iGuide, Kuula and similar all register. This is what holds relocating and
            out-of-province buyers on the page instead of deferring to a showing they may not book.
          </Row>
        </Section>

        <Section title={DIMENSION_LABELS.copy} weight={WEIGHTS.copy}>
          <div className="rounded-xl bg-[var(--color-canvas)] p-3 text-sm leading-relaxed">
            <span className="font-semibold">For {vertical} listings: </span>
            {VERTICAL_COPY_GUIDANCE[vertical]}
          </div>
          {COPY_MAX.map((c) => (
            <Row key={c.key} label={c.label} points={pts(c.max, WEIGHTS.copy)}>
              {c.key === "detail" &&
                'Scored on concrete, verifiable detail — not length. "Beautiful home in a desirable neighbourhood" and "1908 Craftsman with original quarter-sawn oak millwork" are the same length and describe completely different listings. Name materials, dimensions, period, and real proximity facts.'}
              {c.key === "coverage" &&
                "Whether the copy covers what a buyer of this specific property needs to know. Gaps cost points even when the prose is good."}
              {c.key === "filler" &&
                'Full marks means no generic praise at all. "Must see", "great location", "charming" and "won’t last" occupy space without informing anyone.'}
            </Row>
          ))}
        </Section>

        <Section title={DIMENSION_LABELS.data} weight={WEIGHTS.data}>
          <Typography variant="body2" color="text.secondary">
            Every expected field carries equal weight — {pts(perField, WEIGHTS.data)} pts each. A
            blank field is not merely untidy: buyers filtering on a range never see a listing whose
            value is null. It is not ranked lower, it is absent, and nothing in your analytics shows
            it happened.
          </Typography>
          <ul className="flex list-none flex-wrap gap-2 p-0">
            {fields.map((f) => (
              <li key={String(f)}>
                <Chip size="small" variant="outlined" label={FIELD_LABELS[f] ?? String(f)} />
              </li>
            ))}
          </ul>
        </Section>

        <Section title={DIMENSION_LABELS.vertical} weight={WEIGHTS.vertical}>
          <Typography variant="body2" color="text.secondary">
            Judged against the {vertical} rubric specifically. A residential description attached to
            a commercial property scores poorly here even when the writing itself is strong.
            {vertical === "luxury" &&
              ` Listings priced at or above $${LUXURY_PRICE_CAD.toLocaleString("en-CA")} are graded on this rubric automatically.`}
          </Typography>
        </Section>

        <Section title="Discriminatory language" weight={null}>
          <Typography variant="body2" color="text.secondary">
            Not scored, but flagged separately — and the one item here with legal exposure rather
            than commercial cost. Canadian human-rights codes protect family status, marital status
            and receipt of public assistance alongside the grounds you would expect.
          </Typography>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="rounded-xl border border-[var(--color-bad)] bg-white/60 p-3">
              <div className="text-xs font-bold uppercase tracking-wide text-[var(--color-bad)]">
                Describes the buyer
              </div>
              <ul className="mt-2 flex list-none flex-col gap-1 p-0 text-sm text-[var(--color-muted)]">
                <li>&ldquo;Perfect for a young family&rdquo;</li>
                <li>&ldquo;Ideal for professionals&rdquo;</li>
                <li>&ldquo;Quiet building, no children&rdquo;</li>
                <li>&ldquo;Walking distance to churches&rdquo;</li>
              </ul>
            </div>
            <div className="rounded-xl border border-[var(--color-good)] bg-white/60 p-3">
              <div className="text-xs font-bold uppercase tracking-wide text-[var(--color-good)]">
                Describes the property
              </div>
              <ul className="mt-2 flex list-none flex-col gap-1 p-0 text-sm text-[var(--color-muted)]">
                <li>&ldquo;Four bedrooms and a fenced yard&rdquo;</li>
                <li>&ldquo;Nine-minute walk to the Danforth&rdquo;</li>
                <li>&ldquo;Concrete construction between units&rdquo;</li>
                <li>&ldquo;Two places of worship within 1 km&rdquo;</li>
              </ul>
            </div>
          </div>
          <Typography variant="caption" color="text.secondary">
            Describe the property, never the occupant. This tool is a drafting aid, not legal review.
          </Typography>
        </Section>
      </DialogContent>
    </Dialog>
  );
}
