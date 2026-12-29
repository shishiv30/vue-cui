# REQ-20261207-geo-canvas: Geo Intelligence Canvas

| Field        | Value                                                   |
| ------------ | ------------------------------------------------------- |
| Status       | done (human check pending)                              |
| Owner (dev)  | application-developer                                   |
| Requested by | user                                                    |
| Branch / PR  | master                                                  |
| Release      |                                                         |
| Related docs | docs/geo-data.md (Geo canvas page, manifest `profiles`) |

## Why

The geo search should read as a data report: what the user typed, how it was read, and which places matched.

## Scope

- In:
  - The new route `/geo/canvas`, a full-screen canvas.
  - A graph at 70% height, max 900px wide.
  - Three timelines: 01 active (results), 02 bench (keywords, dimensions, metrics), 03 raw (typed text).
  - Client NLP with winkNLP in a Web Worker.
  - Geo matching against the offline index, a detail panel, and reference filter links.
- Out:
  - Changes to `/geo`.
  - Server NLP.
  - Map tiles.

## Requirements

- [x] R1 Every edit shows on line 03 right away: insert, delete, arrows, Home/End, select, undo and paste. A native input is the source of truth.
- [x] R2 Enter, or 2 s idle, converts the query. Keywords, dimensions and metrics animate onto line 02. Corrections are shown, and the raw text is kept.
- [x] R3 Places resolve in the offline geo index, then propagate to county and state. Results show on line 01 as searching, matched, clickable or no match.
- [x] R4 A result with a profile is clickable. The panel shows the profile, the keywords that matched, and the metric values.
- [x] R5 Dimensions with a real listing filter become filter links. "High home value" becomes a price link only when the profile has the median.
- [x] R6 A newer query always wins (query id). Reduced motion is respected. Keyboard focus reaches the chips and results.

## Acceptance criteria

- [x] AC1 `test/geoCanvas.test.js` covers extraction, the debounce and stale drop, projection, filter links, and anchor and parents.
- [x] AC2 `npm run build:vite` passes. wink is only in the worker chunk.
- [x] AC3 In the browser, "best school districs near austn with high home value" gives Austin, TX (clickable), with Travis County and Texas in the graph.

For human verification:

- [ ] Look and feel of the graph, particles and timelines on desktop and mobile.

## Design and decisions

- **New, not reuse.** No canvas or graph component existed.
- **Reused:**
  - `helpers/geoQuery.ts`. Scoring was split out as `scoreGeoItems`, and `findGeoAnchor` and `geoParents` were added.
  - `client/src/utils/geoCache.ts`
  - `helpers/filter.ts`
  - `/api/geo/profile`
- **Renderer:** a custom Canvas 2D renderer (no Cytoscape or MapLibre). Geo nodes use an order-only grid (lat → rows, lng → columns), centered with even gaps.
- **Typo correction:** our own Damerau edit distance over the vocabulary and the geo name words. It is simpler than Fuse for single words.
