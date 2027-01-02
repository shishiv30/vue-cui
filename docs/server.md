# Server Architecture

Process entry is `server/index.ts`. It serves `dist/`, renders `/property` (search) and `/property/sitemap` with Vue, and mounts TypeScript routers. `/sitemap/*` 301-redirects to `/property/sitemap/*`.

## Scope

This document describes the current server runtime implemented under `server/`.

Key areas:

- Express bootstrap and middleware
- Route topology
- Controller/config contract
- API and SOA proxy behavior
- Local page and comp data under `data/`

## Runtime Entry

Main entry is `server/index.ts`.

At startup it wires:

- API docs (`/api-docs`)
- Compression middleware
- Session middleware (none for bots; cookie `httpOnly`, `sameSite=lax`, `secure` when deployed)
- CORS and headers
- SOA request log context
- Vue SSR for `/` (home), `/document`, `/about/geosearch`, and `/property*`
- Main router (`server/routes/index.ts`)
- Geo Fuse warmup
- Boundary box index for `/api/geo/locate` (background, after listen)

Geo is local: `getGeoData()` (`data/index.js`, CSV → `dist/*.json`) is the only geo source at runtime. Records carry upstream ids (`cityId`, `countyId`, `nbhdId`), read by `searchGeoIdsByGeo` (`helpers/geo.ts`) with no upstream call. Details: [geo-data.md](geo-data.md).

## Route Topology

Router composition in `server/routes/index.ts`:

- Page and HTML routes via:
  - `sitemap.ts` (`/sitemap*` 301 to `/property/sitemap*`)
- API routes:
  - `/api/geo-canvas/feedback` -> `api.geoCanvasFeedback.ts`
  - `/api/admin` -> `api.admin.geoCanvas.ts`
  - `/api/workflow` -> `api.workflow.ts` (`get`, `save`, `clear`; saved per session)
  - `/api/track` -> `api.track.ts` (event batches to log lines)
  - `/api/value` -> `api.value.ts` (`get`; home value, rate limited, never cached)
  - `/api` -> `api.account.ts` (`/me`, `/user/*`, `/profile/*`)
  - `/api` -> `server/routes/api.ts`
  - `/api/soa` -> `server/routes/api.soa.ts`

SOA prefixes currently mounted in `server/routes/api.soa.ts`:

- `/api/soa/property/<named>`

No catch-all proxy (it would expose `SOA_API_KEY` to any caller).

## Request Lifecycle (Page Rendering)

Every HTML page is Vue SSR in `server/index.ts`. There is no server template engine.

```mermaid
flowchart TD
  request["Incoming request"] --> classify["server/index.ts: / , /document or /property*"]
  classify --> state["server/utils/propertyPageState.ts (config.get)"]
  state --> render["client/src/entry-server.ts render(url, state)"]
  render --> shell["client/src/index.html shell + __INITIAL_STATE__"]
```

JSON routes in `server/routes/api.ts` use `BaseController(req, res, configName)` → `config.beforeGet` → `config.get` → `toData`.

POST routes opt into `guard()` (`server/middleware/guard.ts`): origin, JSON content type, body size, rate limit. Allowed origins come from `APP_HOST` (in development also the Vite server). New routes answer with `sendResult` (`server/utils/sendResult.ts`): the data, or `{ error: { code, requestId } }` ([codes](integration/api/errors.md)).

## Controller and Config Contract

`server/controllers/index.ts` (`BaseController`) orchestrates config-driven behavior and registers route configs.

Other modules in `server/controllers/*` (route configs, e.g. `property.ts`) commonly define:

- `name`
- `beforeGet(payload)` (optional)
- `get(payload)` (required; page SEO is part of the returned model)
- `preload(payload)` (optional)

`server/controllers/configBase.ts` contains the contract reference used by this architecture.

### `toData`

`toData` sends JSON `{ code, data, error, cost }` with `data.meta` from `initialMeta`. Vue SSR and the JSON API call the same `config.get()`. Example: property SSR and `GET /api/property/detail/:prId` share [`server/controllers/property.ts`](../server/controllers/property.ts).

Listing SOA → metadata → comp models: [`docs/listing-data-pipeline.md`](listing-data-pipeline.md).

## API and Proxy Pattern

### App API (`/api`)

`server/routes/api.ts` serves app-facing endpoints and model mapping helpers.

### SOA API (`/api/soa`)

- Route adapters are split by domain (`property`, `school`).
- Market statistics has no HTTP route. Page configs call `soa.market` (`server/soa/index.ts`).
- Page configs: `home` (`/`, zero upstream calls), `property`, `trends` (`/property/trends/:state/:place`), sitemap configs.
- Upstream calls are centralized through fetch helpers in `server/soa/client.ts`.
- No geoarea route or fetch helper in the server; no school or POI upstream either: schools and POIs read `data/schools/` and `data/poi/` (`server/utils/schoolRows.ts`, `poiRows.ts`).

## Data Source Strategy

Comp seeds (footer) and geo data are imported from local `data/` modules. The EJS `/page/:key` route and its `data/page/` sections were retired.

## Dev and Environment Behavior

Environment resolution is controlled in `server/config.ts` (SOA hosts, key and timeout: `server/soa/config.ts`, same rules, files in `server/soa/`):

- development -> `.env` then `.env.local`
- stage -> `.env.stage`
- production -> `.env.production`

Secrets (`SOA_API_KEY`, `SESSION_SECRET`, map keys, NAS credentials) live only in these local env files. They are git-ignored and `.dockerignore`d. Docker gets them at runtime through `env_file` in `docker-compose.yml`, never in the image.

`SESSION_SECRET` is required in production and stage (the server refuses to start without it). In development a random secret is generated per process.

Defaults:

- `PORT=3000`
- Vite dev server port `3001` (`DEV_SERVER_PORT`)

## Testing Status (Server Focus)

Included in `npm run test`:

- `test/basecontroller.config.test.js` — BaseController / config contract
- `test/property.get.test.js` — property `get()` return shape (no SOA when no `prId`)
- `test/propertyGeoRedirect.test.js` — property geo canonical redirect
- `helpers/__tests__/property.test.js` — SOA metadata and detail comp mappers
- `helpers/__tests__/datetime.test.js`
- `helpers/__tests__/htmlPath.test.js`
- Root scripts: `test-geo-mapping.js`, `test-auto-detection.js`, `test-dialog-plugin.js`

Run subset:

```bash
npm run test:basecontroller
```

Full suite:

```bash
npm run test
```

No Playwright/e2e in repo; optional UI checks via `npm run test:lighthouse` (Docker + Lighthouse).

The refactor plan (uiData, step logs, Pinia) is [server-refactor.md](server-refactor.md).

## Known Risks to Track

- SOA fetch helper error handling should consistently map upstream failures to explicit HTTP errors.
- Session secret should be supplied via env in all environments.
- A few older abstractions appear underused and may be candidates for cleanup.

Treat this section as an architecture watchlist, not a replacement for issue tracking.
