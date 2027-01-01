# REQ-20270101-layout-demo-animation: Layout demo border and case-2 motion

| Field        | Value                          |
| ------------ | ------------------------------ |
| Status       | built (human check pending)    |
| Owner (dev)  | application-developer          |
| Requested by | user                           |
| Branch / PR  |                                |
| Release      |                                |
| Related docs | `docs/property-page-layout.md` |

## Why

`/layout` is the page used to watch property layout switches. The detail placeholder still reads as a framed box, and case-2 switches do not always move. The first motion notes were not a reverse pair (close was not the reverse of open). This change uses the corrected, mirror-symmetric spec.

## Scope

- In: `/layout` (`client/src/pages/LayoutDemo.vue`, `LayoutDemo.scss`), `/property` (`Property.vue`), and the shared layout (`usePropertyLayout.ts`, `useViewTransition.ts`, `Property.scss`).
- Out: case 1 portrait phone layout animation (keep the current motion, or none extra). `prefers-reduced-motion: reduce`: no animation.

## Current code (read 2027-01-01)

- `/layout` uses the `Property.scss` grid. Placeholders live in `LayoutDemo.scss`. `.detail .placeholder` has no `border` rule.
- Case 2 list widths today: **full** `.result-list.view-grid`; **half** `.result-detail.view-grid` (list left, detail right), `.result-list.view-map` / `.view-chat` (map or chat left, list right); **none** `.result-detail.view-map` / `.view-chat` (list `display: none`).
- `useViewTransition.ts` FLIPs result cards only on `grid` ↔ `detail`. Other switches apply with no motion. Duration `VIEW_FLIP_MS` 500; CSS `.view-animating` `transform 0.5s`. No reduced-motion check in that helper.
- `LayoutDemo.vue` mirrors `Property.vue` switches. Chat open/close and some map toggles set flags and skip `applyView`. `Property.vue` `closeDetailMap`, `closeChat`, and chat/map flags also skip `applyView`.
- `$case-2` in `Property.scss` is `(min-width: 640px), (orientation: landscape)` (`$screen-sm-min`). The file comment, `docs/property-page-layout.md`, and `WIDE_QUERY` in both pages say case 2 is portrait wider than 959px, or any landscape.

## Requirements

- [x] R1 `/layout` detail placeholder (`.page-layout .detail .placeholder`) has no border.
- [x] R2 On case 2, every change of result-list width (full / half / none) runs the motion below. Close is the reverse of open.
- [x] R3 Result items that stay visible and change place: fly (FLIP), same as today’s card move.
- [x] R4 Result items that hide or show: fly out / fly in. Same motion both ways.
- [x] R5 Detail panel (right): fly in from the right / fly out to the right.
- [x] R6 Map or chat panel (left): fade in / fade out.
- [x] R7 Order, always: leaving thing leaves first, then remaining layout, then arriving thing arrives.
- [x] R8 Pair A, full ↔ half. Open: items fly to half and leave blank for the coming panel; then the panel arrives (detail flies in if on the right; map/chat fades in if on the left). Close: panel leaves (detail flies out, or map/chat fades out); then items fly to full.
- [x] R9 Pair B, half ↔ none. Open none: items fly out; then the coming panel arrives (detail flies in on the right, or map/chat fades in on the left). The panel that was already there stays. Close to half: leaving panel leaves (detail flies out, or map/chat fades out); keep the blank on that side; then items fly in.
- [x] R10 Case 1: keep current motion (today: FLIP on `grid` ↔ `detail` only). No extra case-1 motion.
- [x] R11 Reduced motion: no animation; layout still switches.
- [x] R12 Shared helper and CSS. `LayoutDemo.vue` and, if needed, `Property.vue` call the same switches so `/property` uses the same case-2 motion.

## Acceptance criteria

- [x] AC1 `rg` on `LayoutDemo.scss` and `Property.scss`: no border on `.page-layout .detail` or `.detail .placeholder`.
- [x] AC2 `test/viewTransition.test.js` covers pair A and pair B order (leave, then layout, then arrive) and close as reverse of open. `npm test` passes.
- [x] AC3 `useViewTransition.ts` (or the shared switch) skips motion when `prefers-reduced-motion: reduce`.
- [x] AC4 `npm run build:vite` passes.
- [x] AC5 After ship: `docs/property-page-layout.md` describes case-2 motion (full / half / none, motion types, order, reduced motion).

For human verification (look and feel, interaction):

- [ ] `/layout` detail placeholder: no border.
- [ ] Case 2: full ↔ half and half ↔ none, both ways, match R3–R9 (items, detail, map, chat).
- [ ] Case 2: close looks like open played backward.
- [ ] Case 1 portrait: no new motion.
- [ ] Reduced motion: switches with no animation.
- [ ] `/property` case 2: same motion as `/layout` if call sites changed.

## Design and decisions

Adopt this. Close is the reverse of open. Reuse `useViewTransition.ts` and `.view-animating`. Extend; do not add a second motion helper.

Corrected spec (user asked to fix a spec that was not mirror-symmetric). Original gaps:

- 2.2 said fade out items, 2.3 said items fly in: not reverse. Corrected: fly out / fly in.
- 2.2 said fade in map/chat always: wrong when going from map+list to map+detail (the coming panel is detail, which flies in).
- 2.3 only covered close map/chat. Also cover close detail: detail flies out, keep blank on the right, items fly in.
- 2.1 and 2.4 were already a reverse pair; keep them.

### Problem

- `/layout` uses the property grid. Cards FLIP only on grid ⇔ detail (`useViewTransition.ts`, `.view-animating`, `0.5s ease-in-out`). Map, chat, and half ⇔ none snap. Panels appear and vanish with `v-if`.
- `.view-animating` has no reduced-motion fallback.
- `/layout` detail placeholder: user asked to drop its border. Code has no `border` rule; human check on `/layout`.
- `$case-2` is 640px; this motion uses the user query `(min-width: 960px), (orientation: landscape)`.

List widths on case 2: **full** = list full width; **half** = list half (left beside detail, or right beside map/chat); **none** = list hidden (map/chat + detail).

### Proposal

Motion: duration `5 * --animation-time` (0.5s, same as today’s FLIP). Easing `ease-in-out`. `transform` and `opacity` only. Reduced motion: no FLIP, fly, or fade.

| Thing              | Stay and move | Hide / show                                               |
| ------------------ | ------------- | --------------------------------------------------------- |
| Result items       | FLIP          | fly out / fly in (same path both ways)                    |
| Detail (right)     | —             | fly in from right / fly out to right (`translateX(100%)`) |
| Map or chat (left) | —             | fade in / fade out                                        |

Item fly: toward the blank they leave or enter. List left (beside detail): fly left. List right (beside map/chat): fly right.

Order, always: leave → layout (FLIP items that stay; keep the blank) → arrive. Skip an empty phase. Ignore extra clicks while `.view-animating`.

**A. full ↔ half**

- Open: items FLIP to half; blank stays for the panel; then the panel arrives (detail flies in from the right, or map/chat fades in on the left).
- Close: panel leaves (detail flies out, or map/chat fades out); then items FLIP to full.

**B. half ↔ none**

- To none: items fly out; then the coming panel arrives (detail flies in, or map/chat fades in). A panel already on the other side stays.
- To half: leaving panel leaves; keep the blank on that side; then items fly in.

**Half ↔ half** (list stays half, may change side, e.g. list+detail → map+list): leaving panel leaves, items FLIP, arriving panel arrives. Close is the reverse.

**Map ↔ chat**, list width unchanged: old panel fades out, then the new panel fades in. Items stay.

Responsive: this motion only on `(min-width: 960px), (orientation: landscape)`. Case 1: keep today’s FLIP on grid ⇔ detail; no extra motion. Landscape: case 2 motion. No container queries.

States: default grid; hover/focus/active = existing `.btn` and cards; selected = open listing / current view; disabled = Chat while chat is open; loading/empty/error unchanged; animating = `.view-animating` plus panel leave/arrive classes. After arrive, focus the new panel. After close, return focus to the closer.

`/layout` detail placeholder: no border, outline, or frame `box-shadow`. Color fill only.

### UX gain

Mode switch: jump → leave, layout, arrive. Open and close reverse each other. Blank stays until the panel arrives. Open/close stays one click. Clearer, not longer.

### System fit

Reuse FLIP, `.view-animating`, `--animation-time`, case-2 grid, `geo-fly-in` as the fly-from-right pattern. `5 * --animation-time` matches today’s 0.5s. No new duration token. New: panel leave/arrive classes, item fly in/out, map/chat fade. FLIP still measures in JS (existing exception). Panel fly/fade in CSS. No new color, type, or component.

### Cost and risk

A/B is up to two beats of 0.5s. Keep leaving panels in the DOM until leave ends. LCP: none. CLS: blank reserved. INP: ignore clicks while animating. Risk: `$case-2` at 640px vs motion at 960px; portrait 640–959 stays two-column with snap unless the queries align.

### Acceptance

Human checks on `/layout`, case 2, motion on:

- [ ] Detail placeholder has no border.
- [ ] List → detail: cards FLIP to half, blank on the right, then detail flies in from the right.
- [ ] Detail → list: detail flies out to the right, then cards FLIP to full.
- [ ] List → map or chat: cards FLIP to half, blank on the left, then map/chat fades in.
- [ ] Map or chat → list: panel fades out, then cards FLIP to full.
- [ ] Map/list → map/detail: cards fly out, then detail flies in. Map stays.
- [ ] Map/detail → map/list: detail flies out, blank stays on the right, then cards fly in.
- [ ] Detail/list → map/detail: cards fly out, then map fades in. Detail stays.
- [ ] Map/detail → detail/list: map fades out, blank stays on the left, then cards fly in.
- [ ] Same four checks with chat in place of map.
- [ ] Map ↔ chat: old panel fades out, new panel fades in. Cards stay.
- [ ] Close is the reverse of open for every pair above.
- [ ] Case 1 portrait: no new motion.
- [ ] `prefers-reduced-motion: reduce`: instant layout, no fly or fade.
- [ ] After a panel arrives, focus is in that panel.

Open: gate motion at 960px (user spec) vs `$case-2` 640px. Recommend: motion at 960px as specified.

## Needs developer input

- [x] → application-developer: R1 border. Code has no `border` on `.detail .placeholder`. Which painted edge should go? Name the selector. A (recommended): whatever currently draws a frame on the `/layout` detail placeholder / B: none; drop R1. **Answer: A. `.detail` padding frames the color block. Demo detail: padding 0, placeholder `border: 0`, fill the panel.**
- [x] → application-developer: case-2 gate for this motion. A (recommended): same query as the two-column grid that runs (`$case-2` today: min-width 640px or landscape) / B: user/docs query `(min-width: 960px), (orientation: landscape)` / C: first align CSS, docs, and `WIDE_QUERY`, then gate on that. **Answer: A. User asked for motion whenever the grid layout changes. That grid is `$case-2`.**
- [x] → application-developer: fly-out / fly-in direction for result items (R4). A (recommended): toward the side of the panel that leaves or arrives (detail: right; map/chat: left), reverse on the way back / B: name another path. **Answer: A.**

## Changelog

- 2027-01-01: created (docs-maintainer). Status draft: three developer questions.
- 2027-01-01: `/property` and `/layout` share `usePropertyLayout.ts` for chat, detail-map, snaps, and switches.
