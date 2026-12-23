# REQ-20261222-geo-search-paths: search paths by location, place and POI

| Field        | Value                                                      |
| ------------ | ---------------------------------------------------------- |
| Status       | built, human check pending                                 |
| Owner (dev)  | application-developer + component-developer                |
| Requested by | user                                                       |
| Branch / PR  | `master`, not committed                                    |
| Related docs | [docs/geo-data.md](../../docs/geo-data.md), "Search paths" |

## Why

One rule for where a geo canvas query leads, the same in the reply, the graph nodes and the links.

## Decisions (user, 2026-12-22)

- Place only: place search.
- POI only: nearest the user. No location: ask. Denied: ask for a city, never fall back to the company HQ.
- Place + POI: nearest the place, not the user.
- A kind of place shows the nearest 10; a named one shows all.
- A place link never carries `poi[]`.
- A denied location still works for a school whose full name is unique.

## Requirements

- [x] R1 `addRuntimePlace` asks for the location for any POI or school; source `locate` when unknown.
- [x] R2 `poiCenter`: one place that decides where distances start.
- [x] R3 POI, school, radius, near me and midpoint links keep the listing filters.
- [x] R4 POI-only queries show no city link when POIs were found.
- [x] R5 Reply: school words open the school search; `needLocation` and `needCity` wordings.
- [x] R6 Tests: `test/geoCanvas.searchPaths.test.js`.

## Out of scope

- Several POIs in one query ("near Google and a gym"): still one, workplace first.

## Human checks

- `/geo`, location allowed, then blocked: "3 bed near a hospital", "homes near Google".
- `/geo`: "3 bed near a hospital in Dallas" lists Dallas hospitals and the links keep 3 bed.
- 10 POI nodes stay readable on desktop and phone.
