# REQ-20261208-school-search: School data, school search, school-id home search

| Field | Value |
| --- | --- |
| Status | done (human check pending) |
| Owner (dev) | application-developer + component-developer |
| Requested by | user |
| Branch / PR | `master`: 1b3ba11, 7d841b0 |
| Release | none |
| Related docs | `docs/api/school.md`, `docs/api/geo-sections.md`, `docs/routes-reference.md`, `docs/geo-data.md`, `docs/README.md`, `docs/change-list.md` |

## Why

Users search by school ("middle school Austin", "kid 6 years old"). Needs local school data, a search, and homes by school.

## Scope

- In: items below. Written after the fact (lesson 2026-11-24).
- Out: magnet data, rate limiting `/api/school/*`, shared geo+school pack cache (see `notes/open-questions.md`).

## Requirements

- [x] R1 Data sync: `npm run sync:schools -- [--state] [--year] [--no-soa] [--concurrency]` (`scripts/sync-schools.mjs`, `helpers/schoolSync.ts`). NCES CCD (Urban API) + SOA PUBLIC/CHARTER/PRIVATE, join on NCES id → `data/schools/<st>.csv` (52 files, 142,299 schools). CSV formula guard.
- [x] R2 Sync API `/api/school/manifest`, `/api/school/pack/:state`; client IndexedDB `schoolCache.ts`.
- [x] R3 `helpers/schoolSearch.ts`: `parseSchoolQuery`, `searchSchools`, `schoolHref`, `schoolNameWords`. `/geo`: school result group + top 3 school link nodes. 50 cases.
- [x] R4 Home search by school id (`searchHouse`): `boundaryId` → `/listings/schools/v2`; none → 5 mi box on `/listings/nearbysearch/v2`.
- [x] R5 Search page heading `searchHeading`; Map on `<id>_school` with school pin (`data.poi`) and boundary (`boundaryKey`).
- [x] R6 Map `mergeMaxZoom` → `groupLevel` (default 13).
- [x] R7 Header `autoHide` (default true); property page `false`.
- [x] R8 Geo canvas: row labels, rules, graph outline removed; gutter 28px.

## Acceptance criteria

- [x] AC1 `npm test` passes (`test/schoolSearch.cases.test.js`, skipped without `data/schools`).
- [x] AC2 `/api/school/manifest` lists synced states; unknown state → 404.

For human verification:

- [ ] School pin and boundary show on the map of a `<id>_school` URL.
- [ ] `/geo` school results and canvas look (no row labels or outline).
- [ ] Charter and private school id search returns homes.

## Design and decisions

- Reuse: geo manifest/pack flow copied for schools (duplication logged as an open question).
- No new decisions entry (no team config touched).

## Needs developer input

- None.

## Changelog

- 2026-12-08: created after the fact, status done (docs-maintainer). Docs updated: school.md, geo-sections.md, routes-reference.md, geo-data.md, README.md, change-list.md.
