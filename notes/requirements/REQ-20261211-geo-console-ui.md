# REQ-20261211 Geo console UI layout

Status: built, human check pending (ui-ux-designer). Builder: application-developer (page + `client/scss/_admin.scss`).

## Problem

- `/geo/console` reads as one long stack; status, KPIs, charts and records compete.
- Form controls stretch to the column; filters wrap unevenly.
- Hard-coded px/rem and fallback colors (`#c00`, `#2a2`) instead of tokens.
- A live record arrives with no visual cue.

## Design and decisions

### Layout grid

Container query on `.admin` (`container-type: inline-size`), not viewport media, so it works in any shell.

Mobile (< 40rem): one column, order = header bar, KPIs (2 cols), records, charts (collapsed below).

```
+---------------------------+
| Geo console      * live   |
| pending 3 . 0:42 . v12    |
+-------------+-------------+
| total  1204 | good   980  |
| bad     224 | flipped 31  |
| false 13.8% |             |
+-------------+-------------+
| [Day v] [All|Good|Bad]    |
| [search.............]     |
| row / row / row ...       |
| < prev  1-50  next >      |
+---------------------------+
| line chart | bar | donut  |
+---------------------------+
```

Tablet and desktop (>= 40rem): one column, max-width 72rem; KPIs 5 across; charts 2 cols (line full width, bar + donut row); records after charts.

sm, md, lg (>= $screen-sm-min, user decision 2026-12-11): fixed 150px aside (scrollbar hidden; charts: line + donut only); xs: one column (KPIs 2x, charts collapsed, sticky) + list takes the rest. Rows are one line (pill + query) and expand (details) for chips, note and Good / Bad. Inputs and selects keep fixed max widths, never 100%.

```
+--------------------------------------------------------------+
| Geo console          * live . pending 3 . flush 0:42 . v12   |
+----------------------+---------------------------------------+
| KPIs 2x3 (sticky)    | [Day v] [All|Good|Bad] [search....]   |
| line chart           | row                                   |
| bar chart            | row                                   |
| donut                | ...                                   |
| (left col sticky,    | < prev  1-50  next >                  |
|  own scroll)         |                                       |
+----------------------+---------------------------------------+
```

- Header bar spans both columns (`grid-column: 1 / -1`), title left, status right.
- Left column sticky as today (`top: var(--g3)`, `max-height: calc(100svh - 2 * var(--g3))`).
- Filter bar sticky at top of right column (`position: sticky; top: 0; background: var(--color-bg)`), so filters stay reachable while scrolling 50 rows.

### Tokens

- Spacing: `--g1` inside rows, `--g2` between cards/rows, `--g3` page padding and column gap. No raw rem.
- Radius: `--radius-1` cards, KPIs, rows.
- Borders: `--color-border`. Muted text: `--color-l1`.
- Themes: live/good = `safe`, down/bad = `danger`, connecting = `gray`, admin flag/new = `major`. Use `var(--color-safe)` etc., drop the hex fallbacks.
- Motion: multiples of `--animation-time`; all wrapped in `@media (prefers-reduced-motion: no-preference)`.

### Control widths

- `.admin-filters`: flex, wrap, `gap: var(--g2)`, `align-items: end`.
- Select (day): `width: 12rem`.
- Radio group (`group-btn`): intrinsic width, never stretched.
- Search input: `flex: 1 1 14rem; max-width: 24rem`.
- Note textbox in row: `max-width: 20rem`.
- Mobile: search full row (`flex-basis: 100%`), still `max-width: 24rem`.
- Remove the current blanket `.admin .input { width: 100% }` rule.

### Status states (`.admin-status`)

- `.connecting`: gray dot, slow pulse (opacity, `4 * --animation-time`, infinite).
- `.live`: safe dot, static.
- `.down`: danger dot + text in danger; whole header gets `.admin.down` thin top border `danger`.
- Countdown and version: `--color-l1`, tabular numbers (`font-variant-numeric: tabular-nums`).

### KPIs

- 2x3 grid in left column (desktop), 2 cols mobile, 5 across tablet.
- Label small `--color-l1` on top, value 1.5rem bold below.
- `.bad` value danger; false-report % gets `.warn` (major) when > 20%.
- On value change: add `.changed` for one frame cycle -> background flash `major` at 10% opacity, fade `2 * --animation-time`.

### Records list (row design)

Use existing `List` styles if markup fits; else keep `.admin-rows` ul.
Desktop row: 2-row grid.

```
| [rating pill] query text (bold, 1 line ellipsis)     [Good][Bad] |
| chips summary (muted, small, wrap)         [note..........] admin|
```

- `grid-template-columns: auto 1fr auto`; actions top-right, aligned to first line.
- Density: padding `--g1 --g2`, gap `--g0 --g2`. ~64px per row.
- Rating pill: `.label` style, theme safe/danger; `.flipped` adds a `major` "admin" tag after it (replace `::after` text with a real tag for a11y).
- Left border 0.25rem: `.good` safe, `.bad` danger.
- Actions: `btn small`; the button matching current rating is `.selected` and disabled (one obvious action left).
- Note textbox: commit on blur, max-width 20rem.
- Mobile: query full width; actions move under chips, right-aligned; note full row (max-width 24rem).

### New-row highlight (guide the eye)

- WS record arrives -> prepend with `.admin-row.new`.
- `.new`: slide down from `translateY(-0.5rem)` + opacity 0->1 in `--animation-time`, then background `major` 12% fading to transparent over `6 * --animation-time`. CSS keyframes only; JS removes the class after ~3s or leaves it (animation ends anyway).
- If user scrolled away from top: no jump; show a pill "N new" (`btn small major`) sticky under the filter bar; click scrolls to top and clears.
- Reduced motion: no slide; static `major` left outline for 3s.

### Empty and loading

- Loading: 5 skeleton rows (`.admin-row.loading`, gray blocks, shimmer only if motion allowed); KPIs show `-`; charts keep their box height (no CLS).
- Empty (filter match none): one centered muted line "No records for these filters" + `Clear filters` link-button.
- Down: rows stay; header shows "Reconnecting..." with retry countdown.
- Error loading page of rows: inline `danger` line above the list with Retry.

### Component extensions

None required. Optional, backward compatible: `Select` accepts a `class` passthrough (if not already) so width is set from page CSS. No new tokens.

## UX gain

- Status always visible in one header line.
- Filters stay pinned; no scrolling back up.
- One action per row (current rating disabled).
- New records are noticed without stealing scroll.

## Cost and risk

- CSS only plus 2 small JS toggles (`.new`, "N new" pill). No new deps.
- CLS: fixed chart heights, skeletons sized like rows. INP: 50 rows, fine.

## Acceptance (human)

1. Any width >= 40rem: one column (user decision).
2. < 40rem: single column, KPIs 2 per row, nothing overflows at 360px.
3. Day select ~12rem, search <= 24rem at all widths.
4. WS down -> red dot + "Reconnecting"; live -> green dot.
5. New record: row slides in and fades from highlight; scrolled down -> "N new" pill instead.
6. Rated-good row: Good button disabled, Bad active; admin flip shows "admin" tag.
7. Empty filter shows message + Clear filters.
8. Light and dark themes: all states readable.

- Charts are square (1:1).

9. An open row shows its short report id; a click copies the full id (user request 2026-12-21).
10. A resolved report's note is read-only, not cleared (user decision 2026-12-20).
