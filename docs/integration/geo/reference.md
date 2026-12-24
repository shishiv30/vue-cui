# Geo reference: APIs and functions

| Doc    | Build | Owner                 | Depends on          | Updated    |
| ------ | ----- | --------------------- | ------------------- | ---------- |
| review | todo  | application-developer | [design](design.md) | 2026-12-23 |

One list of everything about geo. Rows marked **planned** do not exist yet. Everything else is in the code today. GEO-06 checks this list again after the change.

`data` = local geo data from `getGeoData()`. `index` = search index from `buildGeoIndex`. `?` = optional.

## Which one do I need?

| I have                   | I want                | Use                                                      |
| ------------------------ | --------------------- | -------------------------------------------------------- |
| A path                   | A geo                 | `getGeoByPath`, with position: `findGeoByPath`           |
| A geo                    | A path                | `getPathByGeo`                                           |
| A geo                    | Its name              | `getGeoPlaceName`                                        |
| Text                     | The best geo          | `findGeoAnchor`, in the browser `findGeoOffline`         |
| Text                     | A list of suggestions | `searchGeoItems`, in the browser `searchGeoOffline`      |
| A point                  | Its state             | `getStateByLatLng` (browser)                             |
| A point                  | Everything it lies in | `locateGeo` **planned**; today `nearestGeo`, by distance |
| A geo                    | Its parents           | `geoParents`; `geoAt` **planned**                        |
| A POI, school, workplace | A geo                 | `toAddressGeo` **planned**                               |
| A listing address        | A geo                 | `mapAddressToGeo`                                        |
| A geo                    | Its map shape         | `getBoundaryKey`, then `GET /api/geo-boundary/:key`      |

## HTTP APIs

All `GET`.

| Path                                              | Input                                                         | Output                                                             | Not found  |
| ------------------------------------------------- | ------------------------------------------------------------- | ------------------------------------------------------------------ | ---------- |
| `/api/geo/locate` **planned**                     | `lat`, `lng`                                                  | `{ state, county, city, zipcode, neighborhood, best, exact }`      | 404        |
| `/api/geo/nearest`                                | `lat`, `lng`                                                  | `{ state, city, county, zipcode, neighborhood }`, nearest centers  | 404        |
| `/api/geo/states`                                 | —                                                             | `{ states: [{ href, text }] }`                                     | —          |
| `/api/geo/state-boundaries`                       | —                                                             | `{ states: [{ state, name, path, lat, lng, population, rings }] }` | empty list |
| `/api/geo-boundary/:key`                          | `key` from `getBoundaryKey`                                   | `string[]`, encoded shapes                                         | 404, `[]`  |
| `/api/geo/manifest`                               | —                                                             | `{ format, states: { TX: version }, profiles: string[] }`          | 503        |
| `/api/geo/pack/:state`                            | `state`: `TX`                                                 | `{ format, state, version, rows }`                                 | 404        |
| `/api/geo/profile/<geoPath>`                      | `tx/austin`                                                   | The place's facts: people, climate, market                         | 404        |
| `/api/geo/image/<geoPath>`                        | `tx/austin`                                                   | `{ src, credit }`                                                  | 404        |
| `/api/geo-section/:section`                       | `schools`, `market`, `forSale`, `sold`; `path` or `lat`+`lng` | The section data, or `null`                                        | 404        |
| `/api/geo`                                        | —                                                             | Page data of the geo page                                          | —          |
| `/api/poi/anchor`                                 | `name`, `lat?`, `lng?`                                        | `{ rows }`: up to 5 sites, the nearest first                       | empty list |
| `/api/school/find`                                | `name`, `level?`, `lat?`, `lng?`                              | `{ rows }`: up to 5 schools                                        | empty list |
| `/api/poi/manifest`, `/api/poi/pack/:state`       | `state`                                                       | As the geo manifest and pack                                       | 404        |
| `/api/school/manifest`, `/api/school/pack/:state` | `state`                                                       | As the geo manifest and pack                                       | 404        |

## Planned pure functions

| Function       | Arguments                                                  | Returns                                                     |
| -------------- | ---------------------------------------------------------- | ----------------------------------------------------------- |
| `toAddressGeo` | `{ street?, city, state, zip, lat, lng, name? }`           | `Geo` of kind `address`; without a street a zip or city geo |
| `geoAt`        | `geo`, `kind`, `data?`                                     | The parent `Geo` of that kind, or `null`                    |
| `locateGeo`    | `lat`, `lng` (reads boundary files: server only, not pure) | The places around the point ([design](design.md))           |

## Path and geo (`helpers/geo.ts`, pure)

| Function                | Arguments                       | Returns                                                                               |
| ----------------------- | ------------------------------- | ------------------------------------------------------------------------------------- |
| `getGeoByPath`          | `path`                          | Raw geo from the words of the path, or `null`. No position                            |
| `findGeoByPath`         | `path`, `data`                  | The local record with `lat`, `lng` and ids, or `null`                                 |
| `findLocalGeo`          | `geo`, `data`                   | The record of the zip, else of its city, or `null`                                    |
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
| `getGeoCityByCityState` | `city`, `state`                 | Raw city geo, or `null`                                                               |
| `getGeoIds`             | `geo`, `data`                   | `{ cityId, countyId, zipcode, nbhdId, geo }`, or `null`. City, zip, neighborhood only |

## Names and states (`helpers/geo.ts`, pure)

| Function            | Arguments   | Returns                                  |
| ------------------- | ----------- | ---------------------------------------- |
| `getGeoPlaceName`   | `geo`       | `Austin, TX 78744`, `Travis County, TX`  |
| `getGeoDisplayText` | `geo`       | One line, with the street for an address |
| `titleCase`         | `text`      | `SOUTHEAST austin` -> `Southeast Austin` |
| `isValidStateCode`  | `stateCode` | `boolean`                                |
| `getStateFullName`  | `stateCode` | `Texas`                                  |
| `getAllStateCodes`  | —           | `string[]`                               |

## Distance and shapes (pure)

| Function           | File                       | Arguments                                  | Returns                                            |
| ------------------ | -------------------------- | ------------------------------------------ | -------------------------------------------------- |
| `metersBetween`    | `helpers/geo.ts`           | `a`, `b` with `lat`, `lng`                 | Meters                                             |
| `milesBetween`     | `helpers/geo.ts`           | `a`, `b`                                   | Miles                                              |
| `geoDistance`      | `helpers/geo.ts`           | `a`, `b`                                   | Rough degrees, for sorting only                    |
| `getBoundaryKey`   | `helpers/geo.ts`           | `geo`; city and neighborhood need `county` | A key such as `county-travis-county-tx`, or `null` |
| `isBoundaryRings`  | `helpers/geo.ts`           | `raw`                                      | `boolean`                                          |
| `decodePolyline`   | `helpers/polyline.ts`      | `encoded`                                  | `{ lat, lng }[]`                                   |
| `decodePolylines`  | `helpers/polyline.ts`      | `encoded[]`                                | One point list per shape                           |
| `buildStateIndex`  | `helpers/stateBoundary.ts` | `rows` from `/api/geo/state-boundaries`    | List for `findStateInIndex`                        |
| `findStateInIndex` | `helpers/stateBoundary.ts` | `index`, `lat`, `lng`                      | State info, or `null`                              |
| `boundsAround`     | `helpers/schoolSearch.ts`  | `lat`, `lng`, `km`                         | `[south, west, north, east]`                       |
| `midpointOf`       | `helpers/poiSearch.ts`     | `a`, `b`                                   | `{ lat, lng, miles }`                              |
| `poiCenter`        | `helpers/poiSearch.ts`     | `geo`, `isTyped`, `userGeo`, `userPoint`   | The point to measure from, or `null`               |

## Search (`helpers/geoQuery.ts`, pure)

| Function           | Arguments                                           | Returns                                                  |
| ------------------ | --------------------------------------------------- | -------------------------------------------------------- |
| `buildGeoPacks`    | `data`                                              | Compact rows per state                                   |
| `unpackGeoRows`    | `state`, `rows`                                     | `GeoItem[]`                                              |
| `buildGeoIndex`    | `items`                                             | `GeoIndex`                                               |
| `findGeoAnchor`    | `index`, `text`                                     | Best `GeoItem`, or `null`                                |
| `searchGeoItems`   | `index`, `text`, `size?`                            | `[{ type, items }]`                                      |
| `geoParents`       | `index`, `item`                                     | Parents, nearest first                                   |
| `nearestGeo`       | `index`, `lat`, `lng`                               | Nearest center of each kind, or `null`                   |
| `normalizeGeoText` | `text`                                              | Clean lowercase text                                     |
| `parseGeoQuery`    | `text`                                              | `{ words, partial, zip, state }`                         |
| `geoCandidates`    | `index`, `words`, `minWords?`                       | Word runs that name a place                              |
| `pickGeoMentions`  | `cands`, `prior?`, `dropped?`, `boost?`, `resolve?` | The places the sentence means, with `choices` when close |

## Links (pure)

These move into one builder: [links standard](../links/standard.md).

| Function                | File                               | Arguments                                                           | Returns                        |
| ----------------------- | ---------------------------------- | ------------------------------------------------------------------- | ------------------------------ |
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

## Browser only (`client/src/utils/`)

| Function              | Arguments       | Returns                                                       |
| --------------------- | --------------- | ------------------------------------------------------------- |
| `loadGeo`             | —               | Promise: number of places read from the browser store         |
| `syncGeo`             | `onProgress?`   | Promise: number of places after downloading changed states    |
| `geoIndexOffline`     | —               | The current `GeoIndex`                                        |
| `findGeoOffline`      | `text`          | Best `GeoItem`, or `null`                                     |
| `searchGeoOffline`    | `text`, `size?` | `[{ type, items }]`                                           |
| `geoParentsOffline`   | `item`          | Parents, nearest first                                        |
| `hasGeoProfile`       | `path`          | `boolean`                                                     |
| `loadStateBoundaries` | —               | Promise: number of states; downloads only when missing or old |
| `syncStateBoundaries` | —               | Promise: number of states; always downloads                   |
| `getStateByLatLng`    | `lat`, `lng`    | State info, or `null`. Load the boundaries first              |
| `locateUser`          | `index`         | Promise: nearest places to the user. Asks for permission      |
| `userPoint`           | —               | `{ lat, lng }` of this page view, or `null`                   |
| `storedUserCity`      | —               | `Austin TX`, or an empty text                                 |

## Server only

| Function                 | File                                | Arguments               | Returns                            |
| ------------------------ | ----------------------------------- | ----------------------- | ---------------------------------- |
| `getGeoData`             | `data/index.js`                     | —                       | All local places by kind           |
| `getGeoIndex`            | `server/routes/api.ts`              | —                       | The server's `GeoIndex`, or `null` |
| `getGeoBoundary`         | `server/routes/api.soa.boundary.ts` | `key`                   | Promise: encoded shapes, or `null` |
| `getGeoCityByIp`         | `helpers/ip.ts`                     | `ip`, `cities?`         | City geo, or `null`                |
| `getNearestCityByLatLng` | `helpers/ip.ts`                     | `lat`, `lng`, `cities?` | City geo, or `null`                |
| `normalizeClientIp`      | `helpers/ip.ts`                     | `ip`                    | Clean IP                           |

## SOA paths: to remove or move

`mapGeoToSOAPath`, `mapGeoPathToSOAPath` (two copies), `mapSOAToGeoPath`: no app code calls them today. See the [guide](guide.md).
