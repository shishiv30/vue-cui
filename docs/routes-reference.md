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
- Market calls have no route: page configs use `soa.market` (`server/soa/market/api.ts`).
- No geoarea routes: geo data is local (`getGeoData()`); schools and POIs are local too (`data/schools/`, `data/poi/`).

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

| Route pattern                                                  | Purpose                                                                                      | Query / params                                                                                                                                                                                                                                                                  |
| -------------------------------------------------------------- | -------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `/`                                                            | Home (config `home`, zero upstream calls)                                                    | —                                                                                                                                                                                                                                                                               |
| `/property/sitemap`                                            | State sitemap                                                                                | —                                                                                                                                                                                                                                                                               |
| `/property/sitemap/:state`                                     | City/county sitemap                                                                          | `state`                                                                                                                                                                                                                                                                         |
| `/property/trends/:state/:place`                               | Market trends (config `trends`): tiles, 6-month bars, nearby cities                          | `place` = city, zip, or `city/neighborhood`; matched before map and geo; unknown geo or no data → 200, sections hidden                                                                                                                                                          |
| `/property/detail_:propertyId`                                 | Listing (one URL per listing)                                                                | Opened from a search: the list stays on that search; close goes back to it. Opened directly: list = listing zip (city if no zip) + status (`/sold`, `/rentals`). Old `/property/<geo>/detail_<id>`, `/property/detail/...`, `?id=` → 301 here                                   |
| `/property/detail_:propertyId[/search][/sold\|/rentals]?query` | Listing + the search beside it                                                               | The tail and query are the list's search, rendered in SSR: status path + filters on the listing zip; `?ne&sw&zoom` adds the map box (map opens beside); `/search` = map box only, no boundary. Filter and map changes rewrite this url. Canonical stays `/property/detail_<id>` |
| `/property/:state/:city/:id_school`                            | Homes inside that school boundary                                                            | School id is the `baseInfo` id (NCES id works). Search is `POST /listings/schools/v2`                                                                                                                                                                                           |
| `/property/:state[/:geoSlug][/:id_school]/@lat,lng`            | Map view: pins + listings (`view-map`); a school search adds the school pin and its boundary | Server uses geo catch-all; Map / List button beside the result title (state, city, zip)                                                                                                                                                                                         |
| `/property/search`                                             | IP-based listing search                                                                      | `req.ip` / `?ip=`; no geo path                                                                                                                                                                                                                                                  |
| `/property/:geoPath(*)`                                        | Geo grid (catch-all)                                                                         | Canonical redirect when path normalizes                                                                                                                                                                                                                                         |

Status lives in the search path: for sale `''`, sold `/sold`, rental `/rentals` (before `/@lat,lng` on map URLs). Old `?propertyStatus[]=` → 301.

SSR `<link rel="canonical">` (`<!--app-head-->` in `client/src/index.html`): listing → `/property/detail_<id>`; search / map → `/property/<geoPath>` + status suffix, no query; other pages → request path without query.

JSON (same `property.get()` model, `toData`):

| Method | Path                                 | Notes                                                                                                                                                                                                                                                |
| ------ | ------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GET`  | `/api/home`                          | Home page state for client navigation                                                                                                                                                                                                                |
| `GET`  | `/api/property/trends/:state/:place` | Trends page state (`uiData`) for client navigation                                                                                                                                                                                                   |
| `GET`  | `/api/property/detail/:prId`         | SPA detail fetch; optional `geoPath` query                                                                                                                                                                                                           |
| `GET`  | `/api/property/search`               | IP geo search (`req.ip` or `?ip=`)                                                                                                                                                                                                                   |
| `GET`  | `/api/geo-section/:section`          | Lazy below-fold section: schools, places, market, forSale, sold. Query `path` or `lat`+`lng`; homes also `exclude`. Empty gives `null` (`no-store`); filled `public, max-age=300`. Unknown gives 404. See [api/geo-sections.md](api/geo-sections.md) |
| `GET`  | `/api/property/search/:path`         | Geo path search (`tx/austin`); `search` falls back to IP                                                                                                                                                                                             |

SOA transport for property: `soa.listing` (`server/soa/listing/api.ts`) called inside the controller (not an internal hop to `/api/soa`). HTTP endpoints for external clients: the named `/api/soa/property/*` routes.

Pipeline: [`listing-data-pipeline.md`](listing-data-pipeline.md).

## Documentation Contract

When adding or changing a route:

1. Update route module.
2. Update this file.
3. If externally consumed, update `docs/soa-api.md` as well.
