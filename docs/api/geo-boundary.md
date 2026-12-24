# Geo boundary

Env var: `GEO_BOUNDARY_DOMAIN` (config: `geoBoundaryDomain`). Read-only `GET {GEO_BOUNDARY_DOMAIN}/{key}`, no auth needed.

Response: JSON `string[]`, Google encoded polylines, one per ring. Drawn by `Map.vue` (`boundaryEncoded`).

Key (lowercase, spaces to `-`; built by `getBoundaryKey` in `helpers/geo.ts`):

| Geo          | Key                                                                  |
| ------------ | -------------------------------------------------------------------- |
| state        | `state-ca`                                                           |
| county       | `county-santa-clara-county-ca`                                       |
| city         | `city-san-jose-santa-clara-county-ca`                                |
| neighborhood | `neighborhood-north-central-san-mateo-san-mateo-san-mateo-county-ca` |
| zipcode      | `zipcode-95121`                                                      |

City and neighborhood need the county from local geo data (`searchGeoIdsByGeo`); missing county gives no key and no boundary.

## Sources

The server reads local files first, then the upstream.

| Source                                                             | Types                        | How it is built                                |
| ------------------------------------------------------------------ | ---------------------------- | ---------------------------------------------- |
| `GEO_BOUNDARY_DIR` (default `data-out/boundaries/out`, gitignored) | state, county, city, zipcode | Census TIGER cartographic files, public domain |
| same dir                                                           | neighborhood                 | copied once from `GEO_BOUNDARY_DOMAIN`         |
| `GEO_BOUNDARY_DOMAIN`                                              | any key not on disk          | live fetch                                     |

The server lists the dir once, so a key that is not local costs no disk read. Keys must match `BOUNDARY_KEY_RE` (`helpers/geo.ts`); names with `.` or `'` make keys that fail it and get no boundary.

Rebuild (about 71k files, 280 MB):

1. `node scripts/boundaries/fetch-tiger.mjs` downloads the zips.
2. `npx tsx scripts/boundaries/build-tiger.mjs` writes the TIGER files; report in `data-out/boundaries/build-report.json`.
3. `npx tsx scripts/boundaries/crawl-upstream.mjs` copies neighborhoods; misses in `data-out/boundaries/neighborhood-misses.txt`.
4. `npx tsx scripts/boundaries/check.mjs` checks structure and compares a sample with the upstream.

## Deploy

The files are not in git. Without them `/api/geo-boundary/:key` asks the upstream for every key, state boundaries are left out unless the upstream has them, and `/api/geo/locate` answers by nearest center (`exact: false`).

1. Build the files (steps above), or take an existing `data-out/boundaries/out`.
2. Copy that folder to a persistent place the server can read (`docker-compose.yml` mounts it read-only).
3. Set `GEO_BOUNDARY_DIR` to it in the app's env (root env files, not `server/soa/`). With Docker, set it in `.env` or the shell: it is the host folder; the default is `data-out/boundaries/out`.
4. Restart: the file list and the outer boxes are read once. A missing folder logs `[geo-locate] no boundary files`; a good one logs the step `geo.locate.index`.

Code: `server/utils/geoBoundary.ts` (local, then `server/soa/boundary/api.ts`; in-memory LRU, 500 keys, concurrent requests share one fetch; failures are not cached).

Lazy load: page state carries only `boundaryKey`. When the search map is shown, the page calls our `GET /api/geo-boundary/:key` (key must match `^[a-z0-9-]{3,160}$`): `200` + `string[]` with `Cache-Control: public, max-age=604800`, or `404` + `[]` (`no-store`). The boundary never blocks SSR.

## State boundaries cache (client)

`GET /api/geo/state-boundaries` returns every state in one body (about 250 KB): `{ states: [{ state, name, path, lat, lng, population, rings }] }`, `rings` = the encoded polylines of `state-xx`. `public, max-age=604800`; states without a boundary file are left out.

`client/src/utils/stateBoundary.ts` keeps it in IndexedDB (`storage.ts`, key `geo:state-boundaries:1`, 7 days):

| Function                       | Use                                                                              |
| ------------------------------ | -------------------------------------------------------------------------------- |
| `loadStateBoundaries()`        | local copy first, download only when missing or stale; returns the state count   |
| `syncStateBoundaries()`        | always download and store                                                        |
| `searchStateByPoint(lat, lng)` | sync `StateInfo` (`state`, `name`, `path`, `lat`, `lng`, `population`) or `null` |

`searchStateByPoint` returns `null` until a load has finished and outside every state (boundaries are simplified, so a point right on the coast can miss). Tests: `test/stateBoundary.test.js`.
