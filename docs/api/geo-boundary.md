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

Code: `server/routes/api.soa.boundary.ts` (in-memory LRU, 500 keys, concurrent requests share one fetch; failures are not cached).

Lazy load: page state carries only `boundaryKey`. When the search map is shown, the page calls our `GET /api/geo-boundary/:key` (key must match `^[a-z0-9-]{3,160}$`): `200` + `string[]` with `Cache-Control: public, max-age=604800`, or `404` + `[]` (`no-store`). The boundary never blocks SSR.