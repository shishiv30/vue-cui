# SOA isolation: build guide

| Doc      | Build | Owner                 | Depends on                                     | Updated    |
| -------- | ----- | --------------------- | ---------------------------------------------- | ---------- |
| approved | doing | application-developer | [design](design.md), [inventory](inventory.md) | 2026-12-23 |

One step per commit. The app works after each step. Run `npm test` and `npm run build:vite` every time.

| Task   | Do                                                                                                                     | Check                                                      |
| ------ | ---------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------- |
| SOA-01 | Keep `logs` in page data (decision 15). Mask tokens, passwords and personal data in curls before any user or lead call | A test: a login curl shows no password, token or email     |
| SOA-02 | Later: same-domain check for public routes, `/api/soa/*` included (decision 16)                                        | Other domains get 403; our pages work                      |
| SOA-03 | Record fixtures: input and **current page output** for search, detail, market, trends, sections                        | Tests pass on the old code                                 |
| SOA-04 | Move `logStep`, `runWithSoaLogs` to `server/utils/`                                                                    | Same log lines                                             |
| SOA-05 | Ignore-file changes, then `server/soa/config.ts` and `client.ts`. Old files re-export                                  | `soa.fetch` test passes; a test image holds no `.env` file |
| SOA-06 | Move market, then boundary, then listing. Smallest first                                                               | SOA-03 fixtures unchanged                                  |
| SOA-07 | Switch filter, vocab and geo canvas to our own values. Vendor geo ids move to `ids/`                                   | URL round-trip tests pass; `npm run eval:geo` unchanged    |
| SOA-08 | Split the mixed mappers                                                                                                | Page output unchanged                                      |
| SOA-09 | Delete re-exports. Add the boundary test and a CI job for `npm test`                                                   | A planted bad import fails the test                        |
| SOA-10 | Swap drill: a stub SOA with other names                                                                                | Only `server/soa/` changed (AC3)                           |

SOA-01 is built: every user or lead call passes `isPrivate: true` to `fetchFromSoa`. Its curl then hides the body, query values and ids. All other calls hide secret and personal fields by name.

SOA-03 is built: `npm run fixtures:soa` records 10 cases (needs the upstream), `test/soa.fixtures.test.js` replays them offline. The output also uses local school and geo data: record again after a data sync, never to hide a failing refactor. Rentals and open houses are covered (14 cases).

SOA-04 is built: `server/utils/requestLog.ts` holds the log. The SOA client adds its curls with `addSoaCurl`.

SOA-05 is built: `server/soa/config.ts` and `client.ts`.

SOA-06 is built: `soa.market`, `soa.boundary` and `soa.listing`. The routes keep only HTTP; local boundary files and their cache are in `server/utils/geoBoundary.ts`. Two unused filter functions were deleted.

SOA-08 is built: `listing/map.ts` returns `Listing`, `market/map.ts` returns `Market` (`helpers/types/`). The app calls `soa.listing.searchListingsByGeo`, `searchListingById`, `searchHistoryById`, `searchNearbyByPoint`, `searchNearbySoldByPoint`; the raw calls serve `/api/soa/property/*` only.

SOA-09 is built: `test/soa.boundary.test.js` (words, imports, allow-list) runs with `npm test`; CI is `.github/workflows/test.yml`.

SOA-10 is built: `test/soa.swap.test.js` and `test/stub-soa/`. Two leaks found and fixed: page rules of a listing (labels, area, geo) moved to `helpers/listing.ts`, and the school lookup of a school search to `server/utils/schoolPlace.ts`. What a new vendor still has to keep: [new-soa-guide](new-soa-guide.md).

## Rules while moving

- Move first, improve later. No behavior change in SOA-04 to SOA-08.
- Follow `rename-or-move-file.md`: `rg` the old path in `docs notes .claude CLAUDE.md .cursor scripts test`.
- `propertyPageState.ts` lists page fields in 3 places. A new field missing there is dropped silently.
- SOA-07 touches the geo canvas parser. Before moving ids, list every reader of `cityId`, `countyId`, `nbhdId`.

## Docs and team config to update

`docs/server.md`, `docs/routes-reference.md`, `docs/folder-ownership.md`, `docs/soa-api.md`, `CLAUDE.md`, rules `dev-logging` and `server-data`, skills `create-api`, `api-investigation`, `local-dev`. The last three groups need charter §9 approval.
