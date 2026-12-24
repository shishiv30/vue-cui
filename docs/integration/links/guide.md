# Links and filters: build guide

| Doc      | Build | Owner                 | Depends on              | Updated    |
| -------- | ----- | --------------------- | ----------------------- | ---------- |
| approved | doing | application-developer | [standard](standard.md) | 2026-12-23 |

One step per commit. Run `npm test`, `npm run eval:geo -- --compare` and `npm run build:vite` every time.

| Task   | Do                                                                                             | Check                                                    |
| ------ | ---------------------------------------------------------------------------------------------- | -------------------------------------------------------- |
| LNK-01 | Record today's links: every filter kind, status, box, school, POI, listing tail                | Tests pass on the old code                               |
| LNK-02 | `formatFilter`, `parseFilter` and the property fields. `helpers/filter.ts` functions call them | LNK-01 unchanged; format, then parse gives the same back |
| LNK-03 | `buildLink`, `parseLink`                                                                       | Round-trip test for every row of the standard            |
| LNK-04 | Move all callers (list below)                                                                  | No hand-built search link is left; LNK-01 unchanged      |
| LNK-05 | `getReferenceLinks`. `GeoCanvas.vue` only fetches, then calls it                               | Same links for all geo canvas test cases                 |
| LNK-06 | Drill: a small second content type with mock data, in tests only                               | No change in parser, geo or link code                    |

LNK-02 goes before SOA-07: both change the filter values.

LNK-01 is built: `test/links.baseline.test.js` checks 227 links in `test/fixtures/links.json`. Change them only on purpose: `UPDATE_LINKS=1 npx tsx --test test/links.baseline.test.js`, then read the diff. Not covered, because the link is built inside a page file or needs the upstream: `Property.vue`, `GeoCanvas.vue`, `Home.vue`, `PageHeader.vue`, `router.ts`, `server/routes/api.ts`, `server/controllers/property.ts`. Check these by hand in LNK-04.

LNK-02 is built: `helpers/filterFormat.ts` reads and writes every filter kind. `PROPERTY_FIELDS` in `helpers/filter.ts` lists the property filters. SOA words stay in `filter.ts` until SOA-07. `inPath` is declared there; LNK-03 uses it.

LNK-03 is built: `helpers/searchLink.ts`. No page uses it yet. Watch these differences from today's readers when moving callers in LNK-04:

| Case                                | Today                             | `parseLink`                                   |
| ----------------------------------- | --------------------------------- | --------------------------------------------- |
| `/Property/…` in capitals           | Opens the page                    | `null`: accept it before moving the server    |
| Listing under a place               | Read as a listing                 | `null`: run `canonicalPropertyUrl` first      |
| Status word not at the end          | Found anywhere after the state    | Only as the last part                         |
| `tx/austin/foo`                     | Read loosely                      | `null`                                        |
| Sold or rental with on-market flags | Flags dropped                     | Flags kept: `getFilterByQuery` must drop them |
| `townhouse`                         | Turned into `condo`               | Kept as `townhouse`                           |
| Map box                             | `minLat`, `maxLat`… in the filter | `search.box`                                  |

`STATUS_PATH` and `inPath` hold the same words: keep only `inPath` in LNK-04.

## Found while recording (kept as they are today)

| Today                                                                                  | Fix in |
| -------------------------------------------------------------------------------------- | ------ |
| School links drop "City" from a real name: `ok/oklahoma`, not `ok/oklahoma-city`       | LNK-04 |
| `propertyStatus[]=sold` on `/property` or `/property/search` gets no 301               | LNK-04 |
| An old place plus an old status needs two 301s                                         | LNK-04 |
| `/property/tx/austin/sold/detail_X` loses `sold`; `/property/detail/…` loses its query | LNK-04 |
| `getCanonicalPropertyGeoRedirectPath` is not used: `/property/austin-tx` gets no 301   | LNK-04 |
| The default `order=desc` is written; a range with min above max is kept                | LNK-02 |

Each fix changes a recorded link, so it is its own commit after the move, never part of it.

## Callers to move

| File                                     | Builds                                                   |
| ---------------------------------------- | -------------------------------------------------------- |
| `helpers/geoCanvas/filterLinks.ts`       | Place + filters                                          |
| `helpers/poiSearch.ts` (`poiHref`)       | Box around a point                                       |
| `helpers/schoolSearch.ts` (`schoolHref`) | School search, city fallback                             |
| `helpers/routes/propertySpaRoutes.ts`    | Status path, listing tail, canonical, old-link redirects |
| `helpers/geo.ts`                         | Nearby, sitemap and breadcrumb links                     |
| `helpers/market.ts`                      | Price links                                              |
| `server/utils/propertyGeoRedirect.ts`    | Old geo paths                                            |
| `server/utils/propertyPageState.ts`      | Reads the listing tail                                   |
| `client/src/pages/Property.vue`          | Reads and writes the search URL                          |
| `client/src/router.ts`                   | Search and listing routes                                |
| `Home.vue`, `PageHeader.vue`             | Search box result                                        |

Search again before starting: `rg "/property" helpers server client/src`.

## Risks

| Risk                                     | Answer                                  |
| ---------------------------------------- | --------------------------------------- |
| Links already shared or indexed break    | LNK-01 first; every old form gets a 301 |
| Client and server read a URL differently | Both use `parseLink`                    |
