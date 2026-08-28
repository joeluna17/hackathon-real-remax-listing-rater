# UI design system

Read this before building or changing any UI in this project.

The language is taken from **heyleo.com** (RE/MAX's "REAL" product). Values below were measured
off the live site with computed styles, not eyeballed. Two things carry most of the identity:
**pill geometry** (`border-radius: 9999px` was the single most common radius on the page, 242
occurrences) and **flatness** (no meaningful shadows — separation comes from 1px hairlines).

## Where the tokens live

Two files, deliberately mirrored. **Change one, change the other.**

| File | Consumed by |
|---|---|
| `lib/theme.ts` | MUI components (`sx`, palette, component defaults) |
| `app/globals.css` `@theme` block | Tailwind utilities (`bg-[var(--color-navy)]`) |

Cascade layers are declared `theme, base, mui, components, utilities`, so a Tailwind utility
always beats an emotion class. Never reach for `!important`.

## Palette

| Token | Hex | Use |
|---|---|---|
| `--color-navy` | `#050E3D` | Primary actions, dark panels, the brand anchor |
| `--color-navy-800` | `#1E2650` | Raised surfaces on navy |
| `--color-navy-700` | `#283058` | Borders and chips on navy |
| `--color-navy-600` | `#373E64` | Muted text on navy |
| `--color-indigo` | `#5E6FDF` | Accent — AI/generated features only |
| `--color-indigo-dark` | `#4553B8` | Accent hover |
| `--color-ink` | `#1D1D1D` | Primary text |
| `--color-slate` | `#3C4659` | Secondary text |
| `--color-muted` | `#727272` | Tertiary text, captions |
| `--color-line` | `#DDDEE4` | Default hairline border |
| `--color-line-strong` | `#CECED2` | Hover/emphasis border |
| `--color-canvas` | `#F7F8FA` | Page background |
| `--color-surface` | `#FFFFFF` | Cards, inputs |
| `--color-good` | `#1B8A5A` | Pass, earned points, positive delta |
| `--color-warn` | `#CC6055` | Caution, partial results (MUI `error.light`) |
| `--color-bad` | `#C0392B` | Fail, missing, violations |

The palette is deliberately small. Reach for an existing token before adding one; a new colour
needs a reason that isn't "this looked nicer".

**Indigo is reserved for AI-generated or AI-assisted surfaces.** On heyleo it marks the assistant.
Using it for ordinary UI dilutes that signal.

## Typography

**Inter**, loaded via `next/font/google` in `app/layout.tsx` as the `--font-inter` variable, so it
is self-hosted with no runtime request and no flash of fallback text.

| Role | Size | Weight | Tracking |
|---|---|---|---|
| `h1` | 1.75rem | 700 | −0.02em |
| `h2` | 1.0625rem | 600 | −0.01em |
| Body | 1rem | 400 | normal |
| Caption / detail | 0.8125rem | 400 | normal |
| Buttons, chips | 0.875rem | 600 | normal |

Negative tracking on headings only. Numeric readouts use `tabular-nums` so figures don't jitter
as they update.

## Geometry

| Element | Radius |
|---|---|
| Buttons, chips, inputs, progress bars, badges | `9999px` (pill) |
| Cards / `Paper` | `16px` |
| Nested blocks inside a card | `12px` |
| Images, screenshots | `8px` |

Pill is the default for anything interactive or label-shaped. If you are reaching for a
small radius on a button, you are drifting off the system.

## Elevation and glass

Surfaces are **frosted**, not flat. This is a deliberate step away from heyleo's flatness on the
shadow side, but the translucency is faithful to it — `rgba(255,255,255,.5)` and `.9` were the
two most common backgrounds measured on that page.

`MuiPaper` applies all of this centrally. **Do not hand-apply glass to individual components** —
change the theme so every surface stays consistent.

| Token | Value | Use |
|---|---|---|
| `--glass-fill` | `rgba(255,255,255,0.72)` | Panel background |
| `--glass-edge` | `rgba(255,255,255,0.65)` | Panel border |
| `--glass-blur` | `20px` | Backdrop blur radius |
| `--shadow-card` | navy-tinted, 8px/24px | Default card |
| `--shadow-raised` | navy-tinted, 16px/40px | Navy panel, modals |

Three rules that keep this from degrading:

1. **Shadows are tinted with the brand navy**, never neutral black. A grey shadow over this
   cool-toned canvas reads as dirty.
2. **Glass needs something behind it.** `body` carries three low-alpha radial washes so blurred
   panels have colour to pick up. On a plain background the blur is pure GPU cost for no effect.
3. **Inputs and text-dense blocks stay opaque.** Reading text against a blurred backdrop is
   measurably harder; `MuiOutlinedInput` is deliberately solid white.

A `@supports not (backdrop-filter)` fallback swaps in a near-opaque panel, so unsupported
browsers get a readable surface rather than a washed-out one.

## Component patterns

**Card** — `Paper` with `className="p-6"`, hairline border, 16px radius, white.

**Navy panel** — `.navy-panel` in `globals.css`. White text, outlined pill chips using
`--color-navy-700` borders. This is the heyleo signature; use it for a focal region, not everywhere.

**Status chip** — pill `Chip`, `size="small"`, `variant="outlined"` for neutral metadata,
filled colour only when the status itself is the message ("Ready to boost").

**Point badge** — pill, `--color-good` fill, white bold text, e.g. `+9`.

**Progress row** — glyph column (`✓` `○` `–` `✕` or a spinner), label, right-aligned detail in
`--color-muted`. Failed rows use `--color-bad` for the detail text.

## Rules

1. Colour carries meaning. Green = earned or passing, red = missing or failing, amber = partial,
   indigo = AI-generated. Never use them decoratively.
2. MUI owns components (inputs, chips, cards, alerts, progress). Tailwind owns layout (flex, grid,
   gap, padding, breakpoints). Don't restyle MUI internals with utilities — use `sx` or the theme.
3. Tailwind cannot see class names built at runtime. `text-${color}` silently produces nothing —
   use a static map keyed by status, as in `components/ScoreCard.tsx`.
4. Never surface a raw error envelope. API failures get a human sentence ("Out of API credits");
   the full text belongs in a debug field, not the UI.
5. Long content scrolls inside its own container. The page body never scrolls horizontally.
6. State the real number. `21.0 / 21.0 pts` beats a bare progress bar, and the numbers must
   reconcile with the scoring maths rather than being written by hand.
