# REQ-20261208-map-search-coords: Map search by lat/lng in the query

| Field        | Value                                                           |
| ------------ | --------------------------------------------------------------- |
| Status       | done (human check pending)                                      |
| Owner (dev)  | application-developer                                           |
| Requested by | user                                                            |
| Branch / PR  | master                                                          |
| Release      |                                                                 |
| Related docs | `docs/listing-data-pipeline.md`, `docs/property-page-layout.md` |

## Why

Map pan and zoom did not search. Coordinates sat in the path (`/@lat,lng`). We want a real viewport search, with the coordinates in the query and kept out of the index.

## Scope

- In: URL contract, server search, noindex, map to URL, remove boundary.
- Out: legacy `/@` redirect (removed, no redirect).

## Requirements

- [x] R1 Query `ne=lat,lng&sw=lat,lng&zoom=N` (4 decimals); path `@` removed.
- [x] R2 `/property/<geoPath>?ne..` is boundary plus bounds, `isHomeRoam: false`; `/property/search?ne..` is bounds only, `isHomeRoam: true`.
- [x] R3 `<meta name="robots" content="noindex">` only with a viewport (page-state `robots` field).
- [x] R4 Map `bounds-change` writes the URL (400 ms debounce, skip first idle, skip unchanged); the map starts at the URL viewport.
- [x] R5 "Remove boundary" on geo pages with a viewport.

## Acceptance criteria

- `npm test`, `npm run build:vite`, `npm run build:lib` pass.
- Human: pan or zoom updates the URL once and the list refreshes; Remove boundary goes to `/property/search?...`; view source shows noindex.
