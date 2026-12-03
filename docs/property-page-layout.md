# Property page layout

Page classes come from `pageStatus` in `client/src/pages/Property.vue`. The page always has one class from each pair:

- `result-list` or `result-detail`
- `view-grid` or `view-map`

Areas are `header`, `nav`, `detail`, `result`, `map`, `aside`, `footer`. The result heading stays inside `result`. `aside` is the geo info block.

Geo sections (aside: market, links, schools; detail: schools, places, market, homes) load lazily when scrolled into view (`v-inview`, 200px margin) via `GET /api/geo-section/:section`. No placeholder: the section stays empty until loaded, then grows to its height (only when on screen, `.grow`; off screen it takes its height at once so nothing below wobbles) and its content flies in from the right (CSS `section-grow` then `geo-fly-in`, off for reduced motion). See [api/geo-sections.md](api/geo-sections.md).

Detail sections (title, tags, photos, description, facts, open houses, timeline) come with the listing data: SSR on a direct load; in-app, the card data renders at once and the full detail (`/api/property/detail/:id`, one call) replaces it. They render directly: no placeholder, no animation.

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

## Heading

When the detail is showing, the listing title is the only `h1`. The result heading in `client/src/components/Result.vue` is an `h2` instead of an `h1`.
