# Listing Quality Scorer

Pre-flight check for Boosted Listings. Paste a remax.ca listing URL, get a 0–100 score, a
ranked list of fixes with point values, a discriminatory-language review, and a rewritten
description.

The framing that matters: boosting a weak listing buys traffic to a bad landing page. This
answers "is this listing ready to promote yet?"

## Setup

Node 20.9+ is required (Next 16). The repo pins it:

```bash
nvm use                      # reads .nvmrc
npm install
```

Add an API key — without one the app still runs, but only the deterministic half scores:

```bash
echo 'ANTHROPIC_API_KEY=sk-ant-...' > .env.local
```

```bash
npm run dev                  # http://localhost:3000
```

## How it scores

| Dimension | Weight | Source |
|---|---|---|
| Media completeness | 35% | Deterministic — photo count, video, virtual tour |
| Copy quality | 30% | Claude — concrete-detail density, not length |
| Data completeness | 20% | Deterministic — MLS field presence |
| Vertical fit | 15% | Claude — graded on residential/luxury/commercial rubric |

Media and data never touch the model: they are counting problems, so an LLM would only add
latency and a chance of being wrong. This is also why the app produces a real scorecard with
no API key at all.

Fix point values are **simulated, not guessed** — each candidate fix is applied to a copy of the
facts, the listing is rescored, and the difference is the point value. The ranking stays honest
and automatically consistent with the weights.

## Scraping

remax.ca server-renders listings, so there is no headless browser — a plain `fetch` is enough.
Two sources, ordered by stability:

1. **schema.org JSON-LD** (`RealEstateListing`) — address, price, description, all photo URLs,
   MLS id. A published contract, and the source for everything scoring leans on.
2. **The MLS spec table** in the markup — beds, baths, lot size, parking. Anchored on MLS field
   labels rather than CSS selectors, which survives redesigns far better.

### Bot protection — read this before demoing

remax.ca challenges request bursts. It does not fail cleanly: it returns **202** (or 403 with no
user-agent) carrying a ~2KB interstitial instead of the listing. The scraper detects this
explicitly, because a success status wrapping an empty page would otherwise score as a real
listing with every field null.

On any scrape failure the app falls back to the last good snapshot in `cache/` and shows a
**cached** badge. Warm the cache ahead of time:

```bash
npx tsx scripts/warm-cache.ts <url> [url...]
```

Do this well before presenting, not five minutes prior. The block is rate-based and lifts on
its own, but you don't want to discover it live.

## MUI + Tailwind

Both are complete styling systems, so the split is deliberate:

- **MUI owns components** — inputs, cards, chips, progress bars, alerts
- **Tailwind owns layout** — flex, grid, gap, padding, responsive breakpoints

Don't restyle MUI internals with Tailwind utilities; use `sx` or the theme.

Two mechanics make it work, both in `app/globals.css` and `app/layout.tsx`:

- **Cascade layers.** `@layer theme, base, mui, components, utilities` puts MUI below Tailwind
  utilities, so `className="mt-4"` beats an emotion class without any `!important`. MUI emits
  into that layer via `enableCssLayer` on `AppRouterCacheProvider`.
- **One baseline.** Tailwind's preflight is not imported; MUI's `<CssBaseline />` is the single
  document reset. Running both means fighting over the same element defaults.

Tailwind 4 is CSS-first — tokens live in the `@theme` block in `globals.css`, mirrored from
`lib/theme.ts`. Change one, change the other.

## Compliance scope

The discriminatory-language review is tuned for **recall**: a missed violation is a legal
problem, a false flag costs five seconds to dismiss. It is framed on Canadian federal and
provincial human rights codes — these are `.ca` listings, so family status, marital status, and
receipt of public assistance are protected grounds, which the US Fair Housing Act framing misses.

It is a drafting aid that surfaces phrasing for a human to judge. It is not legal review, and
the UI says so.

## Layout

```
app/            page, layout, api/score route handler
components/     scorecard, fix list, compliance flags, rewrite diff
lib/scrape/     fetch + JSON-LD + spec-table extraction, disk cache
lib/score/      rubric, deterministic scoring, orchestrator
lib/claude/     client + specificity / fair housing / rewrite analyzers
scripts/        cache warming
```
