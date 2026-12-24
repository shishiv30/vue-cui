# Geo reference: APIs and functions

| Doc    | Build | Owner                 | Depends on          | Updated    |
| ------ | ----- | --------------------- | ------------------- | ---------- |
| review | done  | application-developer | [design](design.md) | 2026-12-24 |

One list of everything about geo. Every row is in the code. Checked against it on 2026-12-24 (GEO-06).

`data` = local geo data from `getGeoData()`. `index` = search index from `buildGeoIndex`. `?` = optional.

## Which one do I need?

| I have                   | I want                | Use                                                           |
| ------------------------ | --------------------- | ------------------------------------------------------------- |
| A path                   | A geo                 | `getGeoByPath`, with position: `searchGeoByPath`              |
| A geo                    | A path                | `getPathByGeo`                                                |
| A geo                    | Its name              | `getGeoPlaceName`                                             |
| Text                     | The best geo          | `searchGeoByText`, in the browser `searchGeoByTextOffline`    |
| Text                     | A list of suggestions | `searchGeosByText`, in the browser `searchGeosByTextOffline`  |
| A point                  | Its state             | `searchStateByPoint` (browser)                                |
| A point                  | Everything it lies in | `searchGeoByPoint` (server), `searchGeoItemByPoint` (browser) |
| A geo                    | Its parents           | `searchParentByGeo`; in the search index `searchParentsByGeo` |
| A POI, school, workplace | A geo                 | `poiAddressGeo` (POI, workplace), `toAddressGeo`              |
| A typed street           | A geo                 | `searchAddressByStreet` (server), `GET /api/geo/address`      |
| A geo                    | Its search links      | `getReferenceLinks`                                           |
| A listing address        | A geo                 | `mapAddressToGeo`                                             |
| A geo                    | Its map shape         | `getBoundaryKey`, then `GET /api/geo-boundary/:key`           |

## HTTP APIs

All `GET`. `locate` and `address` answer `no-store`, keep their URL out of the session history, and fail as `{ error: { code, requestId } }` (503: geo data not loaded).

| Path                                              | Input                                                         | Output                                                             | Not found                      |
| ------------------------------------------------- | ------------------------------------------------------------- | ------------------------------------------------------------------ | ------------------------------ |
| `/api/geo/locate`                                 | `lat`, `lng` (cut to 3 decimals)                              | `{ state, county, city, zipcode, neighborhood, best, exact }`      | 400, 404 (outside the US), 503 |
| `/api/geo/address`                                | `street`; `zip`, or `city` + `state`                          | `Geo` of kind `address`: a school or POI at that street            | 400, 404                       |
| `/api/geo/states`                                 | —                                                             | `{ states: [{ href, text }] }`                                     | —                              |
| `/api/geo/state-boundaries`                       | —                                                             | `{ states: [{ state, name, path, lat, lng, population, rings }] }` | —                              |
| `/api/geo-boundary/:key`                          | `key` from `getBoundaryKey`                                   | `string[]`, encoded shapes                                         | 404, `[]`                      |
| `/api/geo/manifest`                               | —                                                             | `{ format, states: { TX: version }, profiles: string[] }`          | 503                            |
| `/api/geo/pack/:state`                            | `state`: `TX`                                                 | `{ format, state, version, rows }`                                 | 404                            |
| `/api/geo/profile/<geoPath>`                      | `tx/austin`                                                   | The place's facts: people, climate, market                         | 404                            |
| `/api/geo/image/<geoPath>`                        | `tx/austin`                                                   | `{ src, credit }`                                                  | 404                            |
| `/api/geo-section/:section`                       | `schools`, `market`, `forSale`, `sold`; `path` or `lat`+`lng` | The section data, or `null`                                        | 404                            |
| `/api/geo`                                        | —                                                             | Page data of the geo page                                          | —                              |
| `/api/poi/search`                                 | `name`, `lat?`, `lng?`                                        | `{ rows }`: up to 5 sites, the nearest first                       | empty list                     |
| `/api/school/search`                              | `name`, `level?`, `lat?`, `lng?`                              | `{ rows }`: up to 5 schools                                        | empty list                     |
| `/api/poi/manifest`, `/api/poi/pack/:state`       | `state`                                                       | As the geo manifest and pack                                       | 404                            |
| `/api/school/manifest`, `/api/school/pack/:state` | `state`                                                       | As the geo manifest and pack                                       | 404                            |

## Address and parents (pure)

| Function            | File                   | Arguments                                             | Returns                                                                           |
| ------------------- | ---------------------- | ----------------------------------------------------- | --------------------------------------------------------------------------------- |
| `toAddressGeo`      | `helpers/geo.ts`       | `{ street?, city?, state?, zip?, lat?, lng?, name? }` | `Geo` of kind `address`; no street: zip, else city geo; no state or place: `null` |
| `poiAddressGeo`     | `helpers/poiSearch.ts` | `row`, `state?`                                       | `toAddressGeo` of a POI row; a `Near …` street is dropped                         |
| `searchParentByGeo` | `helpers/geo.ts`       | `geo`, `kind`, `data?`                                | The parent `Geo` of that kind, or `null` (also for the same or a lower kind)      |

## Path and geo (`helpers/geo.ts`, pure)

| Function                | Arguments                       | Returns                                                                               |
| ----------------------- | ------------------------------- | ------------------------------------------------------------------------------------- |
| `getGeoByPath`          | `path`                          | Raw geo from the words of the path, or `null`. No position                            |
| `searchGeoByPath`       | `path`, `data`                  | The local record with `lat`, `lng` and ids, or `null`                                 |
| `searchCenterByGeo`     | `geo`, `data`                   | The record of the zip, else of its city, or `null`                                    |
| `toPageGeo`             | `raw`, `data?`                  | The clean `Geo` for a page, or `null`                                                 |
| `getPathByGeo`          | `geo`                           | `tx/austin`, or `null`                                                                |
| `getStatePath`          | `state`                         | `tx`                                                                                  |
| `getCountyPath`         | `county`, `state`               | `tx/travis_county`                                                                    |
| `getCityPath`           | `city`, `state`                 | `tx/austin`                                                                           |
| `getZipcodePath`        | `zipcode`, `state`              | `tx/78701`                                                                            |
| `getNeighborhoodPath`   | `neighborhood`, `city`, `state` | `tx/austin/hyde-park_neighborhood`                                                    |
| `getSchoolPath`         | `schoolId`, `city`, `state`     | `tx/austin/<id>_school`                                                               |
| `cleanGeoPath`          | `path`                          | The same path with safe characters                                                    |
| `geoSlug`               | `name`                          | `St. Louis` -> `st-louis`                                                             |
| `foldGeoText`           | `text`                          | Lowercase, no accents                                                                 |
| `mapAddressToGeo`       | listing `address`               | Geo with position, kind `address`, `city` or `state`, or `null`                       |
| `searchCityNameByPath`  | `city`, `state`, `data`         | The local name: `oklahoma` -> `Oklahoma City`                                         |
| `boundarySlug`          | `text`                          | The name as written in a boundary key                                                 |
| `getGeoCityByCityState` | `city`, `state`                 | Raw city geo, or `null`                                                               |
| `searchGeoIdsByGeo`     | `geo`, `data`                   | `{ cityId, countyId, zipcode, nbhdId, geo }`, or `null`. City, zip, neighborhood only |

## Names and states (`helpers/geo.ts`, pure)

| Function            | Arguments   | Returns                                  |
| ------------------- | ----------- | ---------------------------------------- |
| `getGeoPlaceName`   | `geo`       | `Austin, TX 78744`, `Travis County, TX`  |
| `getGeoDisplayText` | `geo`       | One line, with the street for an address |
| `titleCase`         | `text`      | `SOUTHEAST austin` -> `Southeast Austin` |
| `isValidStateCode`  | `stateCode` | `boolean`                                |
| `getStateFullName`  | `stateCode` | `Texas`                                  |
| `getAllStateCodes`  | —           | `string[]`                               |

Constants in the same file: `stateDict`, `geoType`, `SCHOOLS_GEO_TYPES`, `MARKET_GEO_TYPES`, `CITY_SUFFIX_NAMES`, `KM_PER_MILE`, `BOUNDARY_KEY_RE`.

## Distance and shapes (pure)

| Function                    | File                       | Arguments                                  | Returns                                            |
| --------------------------- | -------------------------- | ------------------------------------------ | -------------------------------------------------- |
| `metersBetween`             | `helpers/geo.ts`           | `a`, `b` with `lat`, `lng`                 | Meters                                             |
| `milesBetween`              | `helpers/geo.ts`           | `a`, `b`                                   | Miles                                              |
| `geoDistance`               | `helpers/geo.ts`           | `a`, `b`                                   | Rough degrees, for sorting only                    |
| `getBoundaryKey`            | `helpers/geo.ts`           | `geo`; city and neighborhood need `county` | A key such as `county-travis-county-tx`, or `null` |
| `isBoundaryRings`           | `helpers/geo.ts`           | `raw`                                      | `boolean`                                          |
| `decodePolyline`            | `helpers/polyline.ts`      | `encoded`                                  | `{ lat, lng }[]`                                   |
| `decodePolylines`           | `helpers/polyline.ts`      | `encoded[]`                                | One point list per shape                           |
| `buildStateIndex`           | `helpers/stateBoundary.ts` | `rows` from `/api/geo/state-boundaries`    | List for `searchIndexedStateByPoint`               |
| `searchIndexedStateByPoint` | `helpers/stateBoundary.ts` | `index`, `lat`, `lng`                      | State holding the point, or within 0.5 km; `null`  |
| `inRing`                    | `helpers/stateBoundary.ts` | `ring`, `lat`, `lng`                       | `boolean`: the point is inside                     |
| `boundsAround`              | `helpers/schoolSearch.ts`  | `lat`, `lng`, `km`                         | `[south, west, north, east]`                       |
| `midpointOf`                | `helpers/poiSearch.ts`     | `a`, `b`                                   | `{ lat, lng, miles }`                              |
| `poiCenter`                 | `helpers/poiSearch.ts`     | `geo`, `isTyped`, `userGeo`, `userPoint`   | The point to measure from, or `null`               |

## Search (`helpers/geoQuery.ts`, pure)

| Function                     | Arguments                                           | Returns                                                  |
| ---------------------------- | --------------------------------------------------- | -------------------------------------------------------- |
| `buildGeoPacks`              | `data`                                              | Compact rows per state                                   |
| `unpackGeoRows`              | `state`, `rows`                                     | `GeoItem[]`                                              |
| `buildGeoIndex`              | `items`                                             | `GeoIndex`                                               |
| `searchGeoByText`            | `index`, `text`                                     | Best `GeoItem`, or `null`                                |
| `searchGeosByText`           | `index`, `text`, `size?`                            | `[{ type, items }]`                                      |
| `searchParentsByGeo`         | `index`, `item`                                     | Parents, nearest first                                   |
| `searchNearestGeoByPoint`    | `index`, `lat`, `lng`, `state?`                     | Nearest center of each kind (in `state`), or `null`      |
| `normalizeGeoText`           | `text`                                              | Clean lowercase text                                     |
| `parseGeoQuery`              | `text`                                              | `{ words, partial, zip, state }`                         |
| `searchGeoCandidatesByWords` | `index`, `words`, `minWords?`                       | Word runs that name a place                              |
| `pickGeoMentions`            | `cands`, `prior?`, `dropped?`, `boost?`, `resolve?` | The places the sentence means, with `choices` when close |

## Links (pure)

Every search link is written by `buildLink` and read by `parseLink` ([links standard](../links/standard.md)).

| Function                | File                               | Arguments                                                           | Returns                        |
| ----------------------- | ---------------------------------- | ------------------------------------------------------------------- | ------------------------------ |
| `buildLink`             | `helpers/searchLink.ts`            | `search`, `types?`                                                  | The link                       |
| `parseLink`             | `helpers/searchLink.ts`            | `url`, `types?`                                                     | `Search`, or `null`            |
| `filterQueryOf`         | `helpers/searchLink.ts`            | `href`, `types?`                                                    | Its filter query string        |
| `getReferenceLinks`     | `helpers/referenceLinks.ts`        | `geo`, `filter?`, `contentType?`, `types?`                          | `[{ id, label, href }]`        |
| `getCanvasLinks`        | `helpers/canvasLinks.ts`           | The geo canvas answer                                               | Reply links and graph nodes    |
| `buildFilterLinks`      | `helpers/geoCanvas/filterLinks.ts` | `parsed`, `geo`, `profile?`                                         | `[{ id, label, href, note? }]` |
| `poiHref`               | `helpers/poiSearch.ts`             | `point`, `miles`, `filterQuery?`                                    | Box search link                |
| `schoolHref`            | `helpers/schoolSearch.ts`          | `school`                                                            | School search link, or `null`  |
| `getNearbyCityLinks`    | `helpers/geo.ts`                   | `center`, `cities`, `basePath`, `{ max, radius }?`                  | `[{ href, text }]`             |
| `getStatesForSitemap`   | `helpers/geo.ts`                   | `basePath`                                                          | `[{ href, text }]`             |
| `getCountiesForSitemap` | `helpers/geo.ts`                   | `state`, `basePath`, `counties`, `cities?`, `searchBase?`           | Links                          |
| `getCitiesForSitemap`   | `helpers/geo.ts`                   | `county`, `state`, `basePath`, `cities`, `zipcodes?`, `searchBase?` | Links                          |
| `getZipcodesForSitemap` | `helpers/geo.ts`                   | `city`, `state`, `basePath`, `zipcodes`                             | `[{ href, text }]`             |
| `getBreadcrumbByGeo`    | `helpers/geo.ts`                   | `geo`, `path`                                                       | `{ links }`                    |
| `getPropertyBreadcrumb` | `helpers/geo.ts`                   | `geo`, `data`, `lastText?`                                          | `{ links }`, or `null`         |

## Typed points and streets (`helpers/geoCanvas/typedPlace.ts`, pure)

| Function         | Arguments                            | Returns                                           |
| ---------------- | ------------------------------------ | ------------------------------------------------- |
| `findTypedPlace` | `text`                               | A typed point, else a street address, else `null` |
| `blankTyped`     | `text`, `typed`                      | The text with those words blanked for the parser  |
| `streetKey`      | `street`                             | One spelling per street                           |
| `resolveTyped`   | `parsed`, `text`, `typed`, `lookups` | Promise: `{ spot?, failed?, approximate? }`       |

## Browser only (`client/src/utils/`)

| Function                    | Arguments             | Returns                                                       |
| --------------------------- | --------------------- | ------------------------------------------------------------- |
| `loadGeo`                   | —                     | Promise: number of places read from the browser store         |
| `syncGeo`                   | `onProgress?`         | Promise: number of places after downloading changed states    |
| `geoIndexOffline`           | —                     | The current `GeoIndex`                                        |
| `searchGeoByTextOffline`    | `text`                | Best `GeoItem`, or `null`                                     |
| `searchGeosByTextOffline`   | `text`, `size?`       | `[{ type, items }]`                                           |
| `searchParentsByGeoOffline` | `item`                | Parents, nearest first                                        |
| `hasGeoProfile`             | `path`                | `boolean`                                                     |
| `loadStateBoundaries`       | —                     | Promise: number of states; downloads only when missing or old |
| `syncStateBoundaries`       | —                     | Promise: number of states; always downloads                   |
| `searchStateByPoint`        | `lat`, `lng`          | State info, or `null`. Load the boundaries first              |
| `searchUserCity`            | `index`               | Promise: nearest city to the user. Asks for permission        |
| `searchGeoItemByPoint`      | `index`, `lat`, `lng` | Promise: `/api/geo/locate`, offline state then center; `null` |
| `userPoint`                 | —                     | `{ lat, lng }` of this page view, or `null`                   |
| `storedUserCity`            | —                     | `Austin TX`, or an empty text                                 |

## Server only

| Function                         | File                               | Arguments                         | Returns                               |
| -------------------------------- | ---------------------------------- | --------------------------------- | ------------------------------------- |
| `getGeoData`                     | `data/index.js`                    | —                                 | All local places by kind              |
| `getGeoIndex`                    | `helpers/geoIndex.ts`              | —                                 | The server's `GeoIndex`, or `null`    |
| `searchGeoByPoint`               | `server/utils/searchGeoByPoint.ts` | `lat`, `lng`                      | Promise: `Located`, or `null`         |
| `searchGeoByPoint.warm`          | `server/utils/searchGeoByPoint.ts` | —                                 | Promise: the box index is built       |
| `createLocator`                  | `server/utils/searchGeoByPoint.ts` | `dir`                             | A `searchGeoByPoint` over that folder |
| `matchKeys`                      | `server/utils/searchGeoByPoint.ts` | `files`, `data`                   | Boundary key -> local record          |
| `toPoint`                        | `server/utils/searchGeoByPoint.ts` | `{ lat, lng }` query              | Point at 3 decimals, or `null`        |
| `searchAddressByStreet`          | `server/utils/addressMatch.ts`     | `{ street, zip?, city?, state? }` | `address` geo, or `null`              |
| `searchBoundaryByKey`            | `server/utils/geoBoundary.ts`      | `key`                             | Promise: encoded shapes, or `null`    |
| `searchCityByIp`                 | `helpers/ip.ts`                    | `ip`, `index?`                    | City geo, or `null`                   |
| `searchNearestCityByPoint`       | `helpers/ip.ts`                    | `lat`, `lng`, `index?`            | City geo, or `null`                   |
| `searchUnknownCityPointByIpInfo` | `helpers/ip.ts`                    | geoip `info`                      | Its point when the city is not ours   |
| `searchUnknownCityPointByIp`     | `helpers/ip.ts`                    | `ip`                              | The same, from an IP                  |
| `normalizeClientIp`              | `helpers/ip.ts`                    | `ip`                              | Clean IP                              |

## Vendor ids and old SOA paths

- `vendorGeoIds(place)` (`server/soa/ids/geo.ts`): the vendor ids of a local record or a `searchGeoIdsByGeo` answer.
- `mapGeoToSOAPath` (`helpers/geo.ts`, used only by `test/test-auto-detection.js`) and `mapSOAToGeoPath` (`helpers/path.ts`, no caller): left over, not for new code.
