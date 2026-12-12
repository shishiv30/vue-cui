# Pure UI

Express server in TypeScript, Vite for client assets, Vue 3 with vue-router and Vuex for `/property` and `/document`.

## Quick start

```bash
npm install
npm run dev
```

Local URLs:

- App server: `http://localhost:3000`
- Vite dev server: `http://localhost:3001`
- Vue property: `http://localhost:3000/property`
- Home: `http://localhost:3000/`
- Vue document: `http://localhost:3000/document`

## Commands

- `npm run dev` runs Vite and `tsx server/index.ts` together.
- `npm run dev:client` and `npm run dev:server` run one side.
- `npm run build:dev`, `npm run build:stage`, and `npm run build:prod` load `.env`, `.env.stage`, and `.env.production`.
- `npm run sync:geo` writes upstream ids into the local geo CSVs (one-time, offline; needs `GEOAREA_API_DOMAIN` and `SOA_API_KEY`). See [geo-data.md](geo-data.md).
- `npm run sync:schools` writes `data/schools/<st>.csv` (NCES CCD + SOA ratings; SOA part needs VPN). Planned: NCES by default, SOA only with `--with-soa`. See [open-data-sync.md](open-data-sync.md) and [api/school.md](api/school.md).
- NCES check: `npm run sync:nces` (download) → `npm run build:nces` → `npm run diff:schools` → `npm run merge:schools` (rules in `mergeNces`, `helpers/schoolSync.ts`). Ours keeps its `id`; NCES id in `nces_id`.
- `npm test` runs the suite in `test/`.

## Pages

Vite builds the Vue app from `client/src/main.ts`. There are no static HTML pages. `/property` and `/document` are server-rendered Vue, not static HTML pages.

## Layout

- `client/src/` Vue app
- `client/src/pages/Document.vue` Vue document catalog
- `client/src/pages/Home.vue` Vue home (`/`)
- `client/src/pages/Property.vue` Vue listing search and detail. Layout: [property-page-layout.md](property-page-layout.md)
- `client/src/pages/PropertyTrends.vue` Vue market trends (`/property/trends/:state/:place`)
- `client/src/pages/PropertySitemap.vue` Vue property sitemap
- `client/scss/` CSS framework
- `server/index.ts` process entry
- `data/` content payloads
- `docs/` guides; geo ids and sync: [geo-data.md](geo-data.md); verified SOA contracts: [api/README.md](api/README.md); local school data, sync API and school search: [api/school.md](api/school.md); geo canvas feedback and admin: [geo-canvas-feedback.md](geo-canvas-feedback.md); local POI service (Overture + PostGIS): [poi-service.md](poi-service.md); open-data sync for geo, school and POI (school id rule): [open-data-sync.md](open-data-sync.md)
- `test/` tests

Open work is listed in [change-list.md](change-list.md).

Storybook on GitLab (S3 and CloudFront, not App Runner): [storybook-ci.md](storybook-ci.md).
