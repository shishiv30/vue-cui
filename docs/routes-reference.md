> Historical. This guide describes the previous EJS property or AWS deploy flow. Current behavior is in README.md and change-list.md.

# Routes Reference

## Top-Level Router

Mounted from `server/routes/index.ts`:

- Page routes: `sitemap.ts` (`/sitemap*` 301 to `/property/sitemap*`). All HTML pages (`/`, `/document`, `/property*`) are Vue SSR in `server/index.ts`.
- API routes: `/api` -> `api.ts`
- SOA proxy routes: `/api/soa` -> `api.soa.ts`

## API Ownership

### `/api/*`

Owned by `server/routes/api.ts`:

- app-specific endpoints (geo/properties/media-oriented handlers)
- mappings and response shaping for client consumption

### `/api/soa/*`

Owned by `server/routes/api.soa.ts` and mounted children:

- `/api/soa/property/<named>` -> `api.soa.property.ts`
- `/api/soa/school/<named>` -> `api.soa.school.ts`
- `api.soa.market.ts` and `api.soa.poi.ts` have no router (fetch functions used by page configs).
- No geoarea routes: geo data is local (`getGeoData()`); geoarea is only used by `npm run sync:geo`.

Named routes only. There is no catch-all proxy: it would let any caller reach SOA with the server's `SOA_API_KEY`. Path params are `encodeURIComponent`-ed before they go upstream.

## Route Ordering Notes

- Specific prefixes are mounted before fallback handlers to prevent broad matches from shadowing specific endpoints.
- SOA routes are intended as adapters/proxies to upstream services with selective normalization.

## Property routes (HTML + JSON parity)

Property sitemap HTML is Vue SSR in `server/index.ts`. Patterns live in [`helpers/routes/propertySpaRoutes.ts`](../helpers/routes/propertySpaRoutes.ts).

**SPA URL patterns** (detail, map, geo grid) are the single source of truth in [`helpers/routes/propertySpaRoutes.js`](../helpers/routes/propertySpaRoutes.js), used by:

- [`helpers/routes/propertySpaRoutes.ts`](../helpers/routes/propertySpaRoutes.ts) — `trends`, `map`, and `geo` patterns (Vue SSR)
- [`client/pages/property/index.js`](../client/pages/property/index.js) — client `Router` rules (`detail`, `map`, `geo`)
- Client `Router` `push` / `replace` / `goto` contract: [`docs/client-js-lifecycle.md`](client-js-lifecycle.md#4-client-router-contract)

When changing property SPA URL shapes, update `propertySpaRoutes.js` and its tests first.

Handler: `BaseController(req, res, 'property')` → [`server/controllers/property.ts`](../server/controllers/property.ts).

| Route pattern                           | Purpose                                                             | Query / params                                                                                                         |
| --------------------------------------- | ------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| `/`                                     | Home (config `home`, zero upstream calls)                           | —                                                                                                                      |
| `/property/sitemap`                     | State sitemap                                                       | —                                                                                                                      |
| `/property/sitemap/:state`              | City/county sitemap                                                 | `state`                                                                                                                |
| `/property/trends/:state/:place`        | Market trends (config `trends`): tiles, 6-month bars, nearby cities | `place` = city, zip, or `city/neighborhood`; matched before map and geo; unknown geo or no data → 200, sections hidden |
| `/property/:geoPath/detail_:propertyId` | Listing on the search page                                          | Same geo path as search, with `/detail_<propertyId>`                                                                   |
| `/property/:state/:city/:id_school`     | Homes inside that school boundary                                   | School id is the `baseInfo` id (NCES id works). Search is `POST /listings/schools/v2`                                  |
| `/property/:state[/:geoSlug]/@lat,lng`  | Map view: pins + listings (`view-map`)                              | Server uses geo catch-all; Map / List button beside the result title (state, city, zip)                                |
| `/property/search`                      | IP-based listing search                                             | `req.ip` / `?ip=`; no geo path                                                                                         |
| `/property/:geoPath(*)`                 | Geo grid (catch-all)                                                | Canonical redirect when path normalizes                                                                                |

JSON (same `property.get()` model, `toData`):

| Method | Path                                 | Notes                                                                                                                                                                                                                    |
| ------ | ------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `GET`  | `/api/home`                          | Home page state for client navigation                                                                                                                                                                                    |
| `GET`  | `/api/property/trends/:state/:place` | Trends page state (`uiData`) for client navigation                                                                                                                                                                       |
| `GET`  | `/api/property/detail/:prId`         | SPA detail fetch; optional `geoPath` query                                                                                                                                                                               |
| `GET`  | `/api/property/search`               | IP geo search (`req.ip` or `?ip=`)                                                                                                                                                                                       |
| `GET`  | `/api/property/detail/:prId/more`    | Below-fold data for one listing (`:prId` = propertyId from `detail_<propertyId>`): `{ schools, places, market, forSale, sold }`, each null when empty. 404 for an unknown property. `Cache-Control: public, max-age=300` |
| `GET`  | `/api/property/search/:path/more`    | Below-fold data loaded after mount: `{ schools }` (`Cache-Control: public, max-age=300`). Registered before the next row                                                                                                 |
| `GET`  | `/api/property/search/:path`         | Geo path search (`tx/austin`); `search` falls back to IP                                                                                                                                                                 |

SOA transport for property: direct imports from `server/routes/api.soa.property.ts` inside the controller (not an internal hop to `/api/soa`). HTTP endpoints for external clients: the named `/api/soa/property/*` routes.

Pipeline: [`listing-data-pipeline.md`](listing-data-pipeline.md).

## Documentation Contract

When adding or changing a route:

1. Update route module.
2. Update this file.
3. If externally consumed, update `docs/soa-api.md` as well.
