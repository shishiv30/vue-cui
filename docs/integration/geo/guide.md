# Geo model: build guide

| Doc    | Build | Owner                 | Depends on          | Updated    |
| ------ | ----- | --------------------- | ------------------- | ---------- |
| review | todo  | application-developer | [design](design.md) | 2026-12-23 |

One step per commit. Run `npm test` and `npm run build:vite` every time.

| Task   | Do                                                                                                    | Check                                                                                              |
| ------ | ----------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| GEO-01 | `toAddressGeo` for POI, workplace, school and listing rows. Path in and out keeps the same address    | One test per source; a row without a street becomes a zip or city geo                              |
| GEO-02 | `geoAt(geo, kind)`                                                                                    | Address -> zip, city, county, state; never down                                                    |
| GEO-03 | Boundary index and `locateGeo` on the server. Ship the boundary files                                 | Border, no-city, hole and off-map cases; the school check beats 72%; startup time and memory noted |
| GEO-04 | `GET /api/geo/locate`. Current location and IP location use it. Remove `/api/geo/nearest` when unused | A point in a big city near a small one gives the big one; no point in logs                         |
| GEO-05 | Parser: typed `lat,lng` and street addresses                                                          | `homes near 30.2672, -97.7431` finds Austin; `eval:geo` does not drop                              |
| GEO-06 | Check and finish the [reference](reference.md) against the code                                       | Every exported geo function and route is listed; planned marks are gone                            |

GEO-01 comes before LNK-05: reference links take geos.

## Clean up on the way

- `mapGeoPathToSOAPath` exists twice (`helpers/geo.ts`, `helpers/path.ts`). No app code calls either. Confirm, then remove. If one is needed, it belongs in `server/soa/`.
- `getNearestCityByLatLng` (`helpers/ip.ts`) and `nearestGeo` do the same job. Keep one.
- Move the comment above `KM_PER_MILE` in `helpers/geo.ts`: it describes `geoDistance`.
