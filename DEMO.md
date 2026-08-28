# Listing Quality Scorer — demo notes

## What it is

RE/MAX sells Boosted Listings and Infinite Creator video. Boosting a weak listing buys traffic to
a bad landing page, and nothing in the current flow asks whether the listing is worth promoting
first. This is that pre-flight check: paste a remax.ca listing URL and get a 0–100 readiness score,
a ranked list of fixes with the points each is worth, a Canadian discriminatory-language review, a
rewritten description, and a before/after image pair for every fix.

The verdict chip on the scorecard is the whole product in one line — "Ready to boost" (80+),
"Boost with caution — fix the top items first" (60–79), or "Not ready to boost" (under 60). Video
presence is 25 of the 35 media points, so the fix list routinely recommends Infinite Creator by
name, with a mockup of what the carousel would look like with a video in the lead frame.

---

## Demo script (~4 minutes)

The sample URL is pre-filled in the input box (hardcoded as `SAMPLE` in `app/page.tsx:22`):

```
https://www.remax.ca/on/toronto-south-riverdale-real-estate/76-pape-avenue-wp_idm73000004-30207041-lst
```

76 Pape Avenue, Toronto (South Riverdale) — $999,000, MLS E13720526, 46 photos, no video, no tour,
year built blank. It scores in the mid-60s, which is the useful demo state: good enough that an
agent would boost it without thinking, bad enough that the tool has something to say.

**1. Open http://localhost:3000.** The URL is already in the box and "Capture before/after
screenshots" is already checked. Say the framing before you click: _"An agent is about to spend
budget promoting this listing. Should they?"_

**2. Click "Score listing".** A live checklist replaces the button spinner, driven by an NDJSON
stream from `/api/score` — eight stages, each one reported by the server as it actually starts and
finishes, with a running elapsed timer. Nothing on it is a timed animation.

**3. The first three stages land in under half a second.** Fetch, extract ("46 photos, 1622-char
description, residential"), and score ("media 60, data 83"). Point at that: the scrape and the
deterministic half of the score are essentially free. Measured at 0.35s.

**4. Copy / compliance / rewrite go active together.** Three model calls fired in parallel
(`lib/score/scorecard.ts:80-88`), so the wall clock is one call rather than three. This is your
window to talk about the weighting — media 35%, copy 30%, data 20%, vertical fit 15%.

**5. Here is the pause — "Capturing listing screenshots", roughly 10 seconds.** Measured at 9.7s.
A real Chromium loads the listing, dismisses the consent dialog, expands the "BUILDING AND
CONSTRUCTION" accordion, and clips two regions. Keep talking through it: this is where you explain
that the screenshots are of the actual live listing, not a rendering. "Rendering recommended
states" follows and takes about 1.5s.

Total with a working API key is roughly 17 seconds; 12 seconds if the model stages fail or are
skipped. Do not click and then go silent.

**6. The scorecard appears.** Overall score, verdict chip, and four dimension bars. Scroll through
the component breakdown — every line shows earned/max already multiplied by the dimension weight
(`components/ScoreCard.tsx:78-79`), so the numbers add back up to 100 and there is no hidden
arithmetic. Media reads "Photos (46) 21.0 / 21.0 pts", "Video 0.0 / 8.8 pts", "3D / virtual tour
0.0 / 5.3 pts".

**7. Ranked fixes — this is the centrepiece.** Three items, ranked:

| Fix                           | Points | Why it ranks there                       |
| ----------------------------- | ------ | ---------------------------------------- |
| Add an Infinite Creator video | +9     | 25 media points × 0.35 weight            |
| Add a 3D or virtual tour      | +5     | 15 media points × 0.35 weight            |
| Fill in year built            | +4     | one of six required fields × 0.20 weight |

Say the part that matters: **those numbers were not written by hand.** Each fix is applied to a
copy of the scraped facts, the listing is rescored, and the difference is the point value
(`lib/score/deterministic.ts:120-203`). Change a weight in `rubric.ts` and the ranking reorders
itself.

**8. Scroll into the before/after pair on "Fill in year built".** Left is a real screenshot of the
listing's own BUILDING AND CONSTRUCTION panel, expanded — Property Type, Stories Total, Structure
Type present, no Year Built row. Right is a mockup of the same panel with a highlighted "Year Built
NEW / 1908" row and a green **RECOMMENDED — NOT THE LIVE LISTING** banner across the top. Note the
caption under it: the value is explicitly a placeholder, "enter the real one from the MLS record".

**9. Discriminatory-language review.** Framed on the Canadian Human Rights Act and provincial codes
— not the US Fair Housing Act. This listing's copy references "the next great family feast",
"homework", and "extended family", so a recall-tuned pass usually surfaces something on family
status. Model output varies; if it comes back clean, say so and move on rather than arguing with
it. The disclaimer at the bottom of the panel is doing real work: this is a drafting aid, not legal
review.

**10. Rewritten description.** Original on the left, rewrite on the right, with the rationale as the
section subtitle. The prompt forbids inventing facts (`lib/claude/rewrite.ts:13-18`) — if the
original copy is thin, the rewrite stays proportionally short.

**Optional closer:** paste the Calgary listing
(`https://qa-mobile.remax-integra.net/ab/calgary-real-estate/523-22-avenue-nw-wp_idm73000004-30151773-lst?boosted`,
already in `cache/`). It has 40 photos, video, and a tour, and scores 84 with an empty fix list —
"Nothing mechanical left to fix." That is the contrast that makes the score mean something.

---

## Key features to call out

**Simulated point deltas.** `buildFixes` in `lib/score/deterministic.ts` builds a list of candidate
fixes, each with a `mutate` function. Every candidate is applied to a copy of the facts, the whole
scorecard is recomputed, and `points = rescore(mutated) - base`. Candidates worth zero are filtered
out, and the rest sort by impact. No fix carries a hand-maintained number that could drift out of
sync with the weights. The fix's prose is also written against the simulated value — `detail` is a
function of `points`, not a static string.

**Deterministic / LLM split.** Media and data never call a model. They are counting problems
(photo count against a 25-photo target, presence of six required fields), so an LLM would add
latency and a chance of being wrong. Consequence: with no `ANTHROPIC_API_KEY` the app still renders
a real scorecard — media and data are exact, copy falls back to a length proxy, vertical fit sits
at 50, and the reason appears in the `degraded` array as a yellow "Partial results" banner
(`lib/score/scorecard.ts:66-74`). Each model stage is independently fallible via
`Promise.allSettled`; a failed rewrite does not take down the compliance review.

**Canadian compliance framing.** `lib/claude/fairhousing.ts` names the Canadian Human Rights Act
and provincial codes such as Ontario's, and enumerates the grounds the US Fair Housing Act framing
would miss: **family status, marital status, and receipt of public assistance**. It is explicitly
tuned for recall — "a missed violation is a legal problem; a flagged phrase that turns out to be
fine costs the agent five seconds to dismiss" — and borderline phrasing is required to come back as
a low-severity flag with the reason, not silence. Each flag returns the verbatim phrase, the ground
implicated, why it steers, and a compliant rewrite that keeps the selling point. The UI states it
is a drafting aid, not legal review.

**Before/after visuals.** "Current" is a real screenshot of the live listing region, clipped from a
Chromium session. "Recommended" is a rendered mockup that always carries a
`RECOMMENDED — NOT THE LIVE LISTING` banner (`lib/visuals/mockup.ts:53`), so it cannot be
mistaken for a real page. The mockups build rows only from fields that were actually scraped
(`mockup.ts:159-160`) — a fabricated "Construction Materials" line on someone else's listing would
be worse than no mockup at all. The gallery region is deliberately clipped to the left column so
the listing agent's headshot and phone number stay out of the frame (`capture.ts:42-44`).

**Scrape architecture.** No headless browser for scraping. remax.ca server-renders listings and
carries a schema.org `RealEstateListing` JSON-LD block, which supplies address, price, description,
all photo URLs, and the MLS id — a published contract, and the source for everything the score
leans on. Beds, baths, lot size and parking come from the MLS spec table in the rendered markup,
anchored on field labels rather than CSS selectors. A real browser is used **only** for
screenshots, and that is not incidental: remax.ca's bot protection rejects plain fetches with a 202
interstitial but lets a real Chromium session through, so the fast path stays on fetch and only the
images pay the browser cost (`lib/visuals/capture.ts:7-11`).

**Label-tolerant extraction.** Different MLS boards label the same fact differently — "Living Area
Range" on one listing, "Above Grade Finished Area" on another. `pickAny` tries candidate labels in
priority order and returns the first hit (`lib/scrape/listing.ts:88-102`). A single hardcoded label
does not fail loudly; it silently reports a populated field as missing, which then surfaces as a
bogus "fill this in" recommendation with points attached. Order matters — "Living Area Range" is
tried before "Living Area", which is a prefix of it and would otherwise shadow it. Two related
traps are handled explicitly: `midpoint` strips commas before parsing, because "1,970" otherwise
parses as 1 and 970 and averages to 486; and `trimLabelBleed` drops trailing words that start the
next label, because the spec table has no delimiter once tags are stripped.

**Bot-challenge detection and cache fallback.** A bot challenge returns HTTP 202 (or 403 with no
user-agent) wrapping a ~2KB interstitial — a success status around a failure. `assertRealListingPage`
checks the status and the presence of `RealEstateListing` in the body, because otherwise every field
parses as null and an empty page scores as a real listing. On any scrape failure the app falls back
to the last good snapshot in `cache/` and the scorecard shows an amber **cached** chip next to the
address.

**Honest progress streaming.** `/api/score` returns NDJSON rather than one buffered response. Every
checklist row corresponds to a step the server actually reported, including "skipped" with the
reason (no API key, no fixes to illustrate) and "failed" with a truncated error. Nothing advances on
a timer.

---

## Setup

Node 20.9+ is required by Next 16; the repo pins it in `.nvmrc` (24). The system default here is
Node 18, so `nvm use` is not optional.

```bash
nvm use
npm install
```

Add an API key:

```bash
echo 'ANTHROPIC_API_KEY=sk-ant-...' > .env.local
npm run dev          # http://localhost:3000
```

Without a key the app still runs — the deterministic half (media 35% + data 20%) scores exactly,
copy falls back to a length proxy, vertical fit sits at 50, and the reason shows in a "Partial
results" banner. Every fix in the ranked list is still real, because fixes are only generated for
the deterministic dimensions.

Screenshots need a Chromium build. `playwright` is a devDependency and normally downloads it on
install; if capture fails with a missing-executable error, run `npx playwright install chromium`.

---

## Demo-day risks

**The API key currently in `.env` has no credit balance.** Verified on a live run today: all three
model stages returned `400 invalid_request_error — Your credit balance is too low`. The app degrades
correctly and still produces a 66 with three ranked fixes and full before/after visuals, but the
compliance review comes back empty, there is no rewrite, and a yellow "Partial results" banner sits
above the scorecard listing three billing errors. **Check this first.** Note also that the key lives
in `.env`, while the README tells you to use `.env.local` — both are loaded by Next, but if you add
a second key expecting it to win, `.env.local` takes precedence.

**remax.ca bot-challenges request bursts.** It does not fail cleanly — 202 with a ~2KB interstitial.
Warm the cache well before you present, not five minutes prior:

```bash
npx tsx scripts/warm-cache.ts   # defaults to the 76 Pape sample; spaces requests 8s apart
```

The block is rate-based and lifts on its own. Do not rehearse the demo ten times in a row. If you
do get challenged live, the cached snapshot serves and the address chip shows **cached** — that is a
recoverable demo, but only if the cache was warmed.

**The screenshot capture adds ~10s** and there is no partial render before it finishes — the
scorecard appears all at once at the end. The progress checklist covers the wait, but you need to be
talking. If you need a fast run, uncheck the screenshots box; you lose the before/after pairs and
the whole request drops to about 2 seconds plus model latency.

**A listing whose markup differs may need new label candidates.** If a field the page clearly shows
comes back as "Missing" in the data dimension, the label in `pickAny` did not match. Add the board's
label to the candidate array in `lib/scrape/listing.ts` — most specific first. `diag.mjs` and
`diag2.mjs` at the repo root are throwaway probes that print which labels a given page actually
contains; useful for exactly this, though they have hardcoded URLs.

**Screenshot framing is offset-based.** Regions are clipped by fixed pixel padding around an anchor
text node ("GALLERY VIEW", "Description") in `capture.ts:41-59`. A remax.ca layout change mis-frames
the crop rather than failing loudly, so glance at the images before you present. A region that
cannot be located is skipped and the fix renders with a "Region not captured" placeholder — the
scorecard survives, the picture does not.

**Rehearse on the exact URL you will demo.** The fix list, and therefore which screenshots get
captured, depends entirely on what that listing is missing.

---

## What is not built yet

- **No fixes for the copy or vertical dimensions.** `buildFixes` only generates media and data
  candidates, so 45% of the score has no ranked, actionable item behind it. The copy weakness shows
  up as dimension notes and the rewrite panel, not as a scored fix you can work top-down. The
  `description` region in `capture.ts` is defined and never requested for the same reason.
- **The route has no hostname allowlist.** `app/api/score/route.ts:8-10` carries a TEMPORARY comment
  saying the remax.ca restriction was lifted so lower environments could be scored, and that this
  makes the route an SSRF pivot into whatever the server can reach. Fine on a laptop, must be
  restored before this is exposed anywhere.
- **An empty scrape can poison the cache.** `scrapeWithCache` prefers a cached snapshot over a
  scrape that returned no description and no images — but if no snapshot exists yet, it writes the
  empty facts anyway. `cache/19066889.json` and `cache/205185132.json` are exactly that: zero
  photos, no description, no address. Those files will now serve as the "last good snapshot" for
  their URLs forever.
- **The cache key is only the URL's last path segment.** A QA-host URL and a production remax.ca URL
  ending in the same slug collide in one file. `cache/523-22-avenue-nw-...json` is from
  `qa-mobile.remax-integra.net`, not remax.ca.
- **Only remax.ca is really supported.** There are cache entries from redfin.com, remax.com and
  heyleo.com, and two of the three scraped to nothing — the extractor requires a schema.org
  `RealEstateListing` block and MLS-style labels in the visible text.
- **Fix labels are the join key between scoring and visuals.** `lib/visuals/index.ts` and
  `lib/visuals/mockup.ts` each keep their own copy of `FIELD_BY_LABEL` and match on strings like
  `"Fill in year built"` and `.includes("Infinite Creator")`. Renaming a label in `rubric.ts`
  silently drops that fix's images with no error.
- **Every mockup launches its own Chromium.** `renderHtml` in `mockup.ts` opens and closes a browser
  per mockup. They run in parallel (about 1.5s for three), but the comment in `index.ts` about a
  single browser session applies only to the "before" screenshots.
- **`hasCredentials()` only checks environment variables.** `getClient()`'s comment says an
  `ant auth login` profile also works, but a profile with no `ANTHROPIC_API_KEY` in the environment
  will be treated as no credentials and all three model stages will be skipped.
- **No tests, and no exported score history.** Nothing regression-tests the extractor against a
  fixture set, which is the thing most likely to break silently. There is also no way to re-score a
  listing later and show the delta — the "did the fixes work" loop is not implemented.
- **`diag.mjs` and `diag2.mjs` are uncommitted debug scripts** left in the repo root with hardcoded
  QA URLs.
