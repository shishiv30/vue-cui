# REQ-20261212-geo-levels-location: Geo levels, location-first sync, HTML prefetch, 1 s query animation

| Field        | Value                                                                          |
| ------------ | ------------------------------------------------------------------------------ |
| Status       | docs-updated (human check pending)                                             |
| Owner (dev)  | application-developer + component-developer                                    |
| Requested by | user                                                                           |
| Branch / PR  | `master`                                                                       |
| Release      | commit 8003b96, no tag                                                         |
| Related docs | `docs/geo-data.md`, `docs/api/poi.md`, `docs/README.md`, `docs/change-list.md` |

## Why

Search is fast (extract < 2 ms), but the canvas waits on a scripted animation (~8–12 s). Data should load by where the user is: the typed geo, or a shared location. POI data should come later and stay close to that geo.

## Decisions

- Two levels. L1 main geo (state, county, city, zip, neighborhood) is 1.6 MB gzip for the whole US, so it keeps its full sync. L2 (school, anchors, category POIs) is fetched per geo: all POI data is 4.9 GB, and anchors alone are 13.6 MB gzip.
- Location only on an explicit user action (Geolocation API gives lat/lng only). Nearest geo is computed from the local L1 index; `/api/geo/nearest` covers the case before the first sync.
- Category POIs are fetched per city (`/api/poi/city/:st/:city`) and stored in IndexedDB.
- A query's animation fits in 1 s (`queryBudgetMs`). The 2 s typing debounce stays.

## Requirements

- [x] R1 Animation budget: `setParsed` ≈ 30 %, `setResults` ≈ 70 % of `queryBudgetMs`. Ambient motion unchanged.
- [x] R2 `nearestGeo(index, lat, lng)` + tests; `GET /api/geo/nearest?lat&lng`.
- [x] R3 "Use my location" on `/geo`: nearest geo, L2 sync for its state + city, default place for queries without a place.
- [x] R4 `GET /api/poi/city/:st/:city` + client city cache; `findPois` offline first.
- [x] R5 SSR prefetch of the page state's L2 packs.
- [x] R6 Docs.

## Human checks

- `/geo`: "Use my location" → city chip; "near Google" with no place; "near a cafe" after the city pack is stored; animation ≈ 1 s after the debounce.

## Changelog

- 2026-12-12: created (docs-maintainer)
- 2026-12-12: shipped in commit 8003b96 on `master`, no release (docs-maintainer)
- 2026-12-12: docs reviewed; `docs/api/poi.md` city route and `poiCity` cache added (docs-maintainer)
- Pending: human check above
