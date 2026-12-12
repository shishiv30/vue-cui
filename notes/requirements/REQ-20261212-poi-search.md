# REQ-20261212-poi-search: POI search (workplace + category nearby)

| Field        | Value                                                                             |
| ------------ | --------------------------------------------------------------------------------- |
| Status       | docs-updated (human check pending, R7 partial)                                    |
| Owner (dev)  | application-developer + component-developer                                       |
| Requested by | user                                                                              |
| Branch / PR  | `master`                                                                          |
| Release      | commit 8003b96, no tag                                                            |
| Related docs | `docs/api/poi.md`, `docs/poi-service.md`, `docs/README.md`, `docs/change-list.md` |

## Why

Users search homes near their workplace ("near Google Mountain View") or near a kind of place ("near a gym in Austin"). Same flow as school search, without boundaries.

## Decisions

- Client IndexedDB holds anchor POIs (named employers, campuses, hospitals, airports, malls) per state + the category vocab. Nearby search runs server-side (PostGIS poi-service).
- ~25 curated categories, one source of truth: `helpers/poiCategories.ts`.
- Workplace = POI name only (no street-address geocoding).
- Distance = straight-line radius. Default per category; "within N miles" overrides.

## Requirements

- [x] R1 Test cases first: `test/fixtures/poiSearchCases.js`, `test/poiSearch.cases.test.js`.
- [x] R2 `helpers/poiCategories.ts`; `poi-service/server.ts` uses it.
- [x] R3 Anchor sync → `data/poi/<st>.csv`; `/api/poi/manifest`, `/api/poi/pack/:state`.
- [x] R4 Client `poiCache.ts` (localforage store `poi`).
- [x] R5 `helpers/poiSearch.ts` `parsePoiQuery`; geo canvas parser POI chip.
- [x] R6 `/api/poi/nearby`; homes within radius of anchor / category POIs.
- [ ] R7 Map: POI pins + radius circle, no polygon. Partial: canvas link nodes + box search; no POI pin on the search map yet.
- [x] R8 Docs updated.

## Human checks

- `/geo`: "homes near Google Mountain View", "near a gym in Austin".

## Changelog

- 2026-12-12: created (docs-maintainer)
- 2026-12-12: shipped in commit 8003b96 on `master`, no release (docs-maintainer)
- 2026-12-12: docs reviewed; `docs/api/poi.md` (city route, nearby cap 20), `docs/api/README.md` updated (docs-maintainer)
- Deviation: R7 (POI pins + radius circle on the search map) not built; gap kept in `docs/change-list.md`
- Pending: human check above
