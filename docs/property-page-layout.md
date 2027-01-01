# Property page layout

Page classes come from `pageStatus` in `client/src/pages/usePropertyLayout.ts`, used by `Property.vue` and the `/layout` demo. The page always has one class from each pair:

- `result-list` or `result-detail`
- `view-grid`, `view-map` or `view-chat` (the Ask button; client state only, X shows the view under it again)

Areas are `header`, `nav`, `detail`, `result`, `map`, `aside`, `footer`. The result heading stays inside `result`. `aside` is the geo info block.

Geo sections (aside: market, links, schools; detail: schools, places, market, homes) load lazily when scrolled into view (`v-inview`, 200px margin) via `GET /api/geo-section/:section`. No placeholder: the section stays empty until loaded, then grows to its height (only when on screen, `.grow`; off screen it takes its height at once so nothing below wobbles) and its content flies in from the right (CSS `section-grow` then `geo-fly-in`, off for reduced motion). See [api/geo-sections.md](api/geo-sections.md).

Detail sections (title, attrs, photos, description, facts, open houses, timeline) come with the listing data: SSR on a direct load; in-app, the card data renders at once and the full detail (`/api/property/detail/:id`, one call) replaces it. They render directly: no placeholder, no animation.

## Sticky

The header is never sticky on this page. The nav is the only sticky bar, at `top: 0`.

## Breakpoints

- **Case 1, one column:** `max-width: $screen-sm-max` and `orientation: portrait`.
- **Case 2, two columns (default):** every other viewport, including landscape at any width and portrait wider than `$screen-sm-max`.

Columns:

- Case 1: `grid-template-columns: minmax(0, 1fr)`.
- Case 2: `grid-template-columns: minmax(0, 1fr) var(--result-width)`.

## Case 1

The header is never sticky. Nav is sticky at `top: 0`.

**Detail** (`.result-detail.view-map` or `.result-detail.view-grid`): show the detail. Remove the map. Hide the filter. Nav is sticky at `top: 0`.

```
header
nav
detail
result
aside
footer
```

**Map** (`.result-list.view-map`): show the map. Remove the detail. Hide nav, result, aside, and footer.

```
header
map
```

**Result** (`.result-list.view-grid`): show the result. Remove the detail and the map. Nav is sticky at `top: 0`.

```
header
nav
result
aside
footer
```

## Case 2

**Map and detail** (`.result-detail.view-map`):

```
header header
nav nav
map detail
map result
map aside
map footer
```

Nav sticky at `top: 0`. Map sticky at `top: var(--nav-height)`.

**Result and detail** (`.result-detail.view-grid`): remove the map. Hide the filter.

```
header header
nav nav
result detail
result aside
result footer
```

Nav sticky at `top: 0`. Result sticky at `top: var(--nav-height)`, height `100dvh - var(--nav-height)`, scrolling on `overflow-y`.

**Map and result** (`.result-list.view-map`):

```
header header
nav nav
map result
map aside
map footer
```

Nav sticky at `top: 0`.

**Result** (`.result-list.view-grid`):

```
header header
nav nav
result result
aside aside
footer footer
```

Nav sticky at `top: 0`.

## Case 2 motion

On the two-column layout, a change of result-list width always animates. Close is the reverse of open.

Widths: **full** (list only), **half** (list beside detail, map, or chat), **none** (list hidden; map or chat beside detail).

| Thing              | Stay and move | Hide / show                                  |
| ------------------ | ------------- | -------------------------------------------- |
| Result items       | FLIP          | fly out / fly in                             |
| Detail (right)     | —             | fly in from the right / fly out to the right |
| Map or chat (left) | —             | fade in / fade out                           |

Order: leaving thing leaves, then the remaining layout, then the arriving thing arrives.

- Full → half: items FLIP to half and leave a blank; then the panel arrives.
- Half → full: panel leaves; then items FLIP to full.
- Half → none: items fly out; then the coming panel arrives. The panel already on the other side stays.
- None → half: panel leaves; the blank stays on that side; then items fly in.

`prefers-reduced-motion: reduce`: layout switches with no motion. Case 1 keeps the card FLIP on grid ⇄ detail only.

`usePropertyLayout.ts` owns chat, detail-map, snaps, and switches. `useViewTransition.ts` runs the motion. `/property` still owns the URL, listing data, and map. `/layout` still owns the placeholders.

## Chat (`view-chat`)

The Ask button in `.result-title` opens GeoCanvas (`.result-chat`). Not in the URL.

- Case 1: chat full screen.
- Case 2, `.result-list.view-chat`: chat left, list right.
- Case 2, `.result-detail.view-chat`: chat left, detail right.
- X closes the chat; the previous `view-grid` / `view-map` comes back. Chat links and POIs navigate; the chat stays open.

## Heading

When the detail is showing, the listing title is the only `h1`. The result heading in `client/src/components/Result.vue` is an `h2` instead of an `h1`.

## Map viewport in the URL

The map view is the list URL plus `ne=lat,lng&sw=lat,lng&zoom=N` (query only). Rules:

- The Map and List links switch the viewport on or off. Map uses the box of the pins.
- On load the map starts at the URL viewport (no boundary or pin fit). Pan or zoom updates the URL after 400 ms (`router.replace`, `index` dropped); the list refetches from it. The first idle of each map is skipped.
- Geo page with a viewport: a "Remove boundary" button in the map actions goes to `/property/search?ne=..&sw=..&zoom=..` (no geo, no boundary).
- URLs with a viewport are `noindex`. See `docs/listing-data-pipeline.md`.
