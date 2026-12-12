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

City and neighborhood need the county from local geo data (`getGeoIds`); missing county gives no key and no boundary.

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

Code: `server/routes/api.soa.boundary.ts` (local then upstream; in-memory LRU, 500 keys, concurrent requests share one fetch; failures are not cached).

Lazy load: page state carries only `boundaryKey`. When the search map is shown, the page calls our `GET /api/geo-boundary/:key` (key must match `^[a-z0-9-]{3,160}$`): `200` + `string[]` with `Cache-Control: public, max-age=604800`, or `404` + `[]` (`no-store`). The boundary never blocks SSR.
