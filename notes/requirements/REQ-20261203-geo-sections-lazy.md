# REQ-20261203-geo-sections-lazy: Lazy geo sections

| Field | Value |
| --- | --- |
| Status | done (human check pending) |
| Owner (dev) | application-developer + component-developer |
| Requested by | user |
| Branch / PR | `master`, not committed |
| Release | none |
| Related docs | routes-reference.md, api/geo-sections.md, api/school.md, api/poi.md, api/marketstatistics.md, api/README.md, property-page-layout.md, change-list.md |

## Why

Below-fold data came from two `/more` routes tied to detail or search. Geo sections should load on demand, from any geo.

## Scope

- In: `GET /api/geo-section/:section`; `Geo*` components; `v-inview` directive; store `loadGeoSection`.
- Out: removed `/more` routes, `getDetailMore`/`getSearchMore`, `store.loadMore`.

## Requirements

- [x] R1 One route for schools, places, market, forSale, sold
- [x] R2 Load when in view; no placeholder, content flies in once loaded
- [x] R3 Aside: GeoMarket (lazy) + LinkGroups + GeoSchools

## Acceptance criteria

- [x] AC1 `test/geo.sections.test.js` passes
- [x] AC2 No `/more` mention left in `docs/`

For human verification:

- [ ] Sections load on scroll (detail and search)
- [ ] Skeleton to content has no layout jump

## Needs developer input

None.

## Changelog

- 2026-12-03: created, docs updated (docs-maintainer)
