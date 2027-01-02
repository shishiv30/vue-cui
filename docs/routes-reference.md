# Routes Reference

## Top-Level Router

Mounted from `server/routes/index.ts`:

- Page routes: `sitemap.ts` (`/sitemap*` 301 to `/property/sitemap*`). All HTML pages (`/`, `/document`, `/about/geosearch`, `/property*`) are Vue SSR in `server/index.ts`.
- API routes: `/api` -> `api.account.ts`, then `api.ts`
- `/api/workflow` -> `api.workflow.ts`, `/api/track` -> `api.track.ts`, `/api/value` -> `api.value.ts`, `/api/geo-canvas/feedback` -> `api.geoCanvasFeedback.ts`, `/api/admin` -> `api.admin.geoCanvas.ts`
- SOA proxy routes: `/api/soa` -> `api.soa.ts`

## API Ownership

### `/api/*`

Owned by `server/routes/api.ts`:

- app-specific endpoints (geo/properties/media-oriented handlers)
- mappings and response shaping for client consumption

### Workflow, tracking, account

| Method | Path                  | Notes                                                                 |
| ------ | --------------------- | --------------------------------------------------------------------- |
| `GET`  | `/api/workflow/get`   | Query `id`; `{ state }`, `null` when nothing is saved                 |
| `POST` | `/api/workflow/save`  | `{ id, state }`; `{ revision }`; 409 on a newer save                  |
| `POST` | `/api/workflow/clear` | `{ id }`                                                              |
| `POST` | `/api/track`          | `{ events }`, up to 50; unknown events and keys are dropped           |
| `GET`  | `/api/me`             | `{ user: { firstName } }` or `{ user: null }`                         |
| `POST` | `/api/user/logout`    | Ends the session                                                      |
| `GET`  | `/api/geo/locate`     | `lat`, `lng`: the places around a point                               |
| `GET`  | `/api/geo/address`    | `street` + `zip`, or `city` + `state`: a school or POI at that street |

Account routes (`/api/user/*`, `/api/profile/*`): [integration/api/endpoints.md](integration/api/endpoints.md).

`POST` routes pass `guard()`. Geo details: [integration/geo/reference.md](integration/geo/reference.md).

### Home value

| Method | Path             | Notes                                                                                                    |
| ------ | ---------------- | -------------------------------------------------------------------------------------------------------- |
| `GET`  | `/api/value/get` | Query `propertyId`; `{ value, low, high, date }`; 404 when there is no value to show; 30 a minute per IP |

Contract: [api/home-value.md](api/home-value.md).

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

Property sitemap HTML is Vue SSR in `server/index.ts`. URL patterns, old-link redirects (`canonicalPropertyUrl`) and listing tails live in [`helpers/routes/propertySpaRoutes.ts`](../helpers/routes/propertySpaRoutes.ts), used by the server and `client/src/router.ts`. Search links are written by `buildLink` and read by `parseLink` ([`helpers/searchLink.ts`](../helpers/searchLink.ts)). Change those and their tests first.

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

Status lives in the search path: for sale `''`, sold `/sold`, rental `/rentals` (before `/@lat,lng` on map URLs). Old links get one 301: `?propertyStatus[]=` on a place or `/property/search` moves into the path, and `austin-tx`, `austin/tx`, `san-mateo-county-ca` become the place path. Bare `/property` keeps its query.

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

Search results need a sign-in: `/api/property/search*`, `/api/property/:geoPath` and `POST /api/soa/property/searchHouse` answer 401 `login_required`; signed-out search pages render without listings. Detail pages, nearby sections, trends, sitemap and geo / school / POI search are public.

SOA transport for property: `soa.listing` (`server/soa/listing/api.ts`) called inside the controller (not an internal hop to `/api/soa`). HTTP endpoints for external clients: the named `/api/soa/property/*` routes.

Pipeline: [`listing-data-pipeline.md`](listing-data-pipeline.md).

## Documentation Contract

When adding or changing a route:

1. Update route module.
2. Update this file.
3. If externally consumed, update `docs/soa-api.md` as well.
