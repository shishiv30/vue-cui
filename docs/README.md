# Pure UI

Express server in TypeScript, Vite for client assets, Vue 3 with vue-router and Pinia for `/property`, `/document`, and `/about/geosearch`.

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
- Geo search presentation: `http://localhost:3000/about/geosearch`
- Layout mode test page (noindex): `http://localhost:3000/layout`

## Commands

- `npm run dev` runs Vite and `tsx server/index.ts` together.
- `npm run dev:client` and `npm run dev:server` run one side.
- `npm run build:dev`, `npm run build:stage`, and `npm run build:prod` load `.env`, `.env.stage`, and `.env.production`.
- Geo data is local (`data/csv/*.csv`); its upstream ids are frozen (`sync:geo` removed). See [geo-data.md](geo-data.md).
- `npm run sync:schools` writes `data/schools/<st>.csv` from NCES only (no VPN). Ratings are frozen in the CSVs. See [open-data-sync.md](open-data-sync.md) and [api/school.md](api/school.md).
- NCES check: `npm run sync:nces` (download) → `npm run build:nces` → `npm run diff:schools` → `npm run merge:schools` (rules in `mergeNces`, `helpers/schoolSync.ts`). Ours keeps its `id`; NCES id in `nces_id`.
- `npm test` runs the suite in `test/`.
- `npm run typecheck` runs `vue-tsc --noEmit`.

## Pages

Vite builds the Vue app from `client/src/main.ts`. There are no static HTML pages. `/property`, `/document`, and `/about/geosearch` are server-rendered Vue, not static HTML pages.

## Layout

- `client/src/` Vue app
- `client/src/pages/Document.vue` Vue document catalog
- `client/src/pages/GeoSearchAbout.vue` Vue geo search presentation (`/about/geosearch`)
- `client/src/pages/Home.vue` Vue home (`/`)
- `client/src/pages/Property.vue` Vue listing search and detail. Layout: [property-page-layout.md](property-page-layout.md)
- `client/src/pages/PropertyTrends.vue` Vue market trends (`/property/trends/:state/:place`)
- `client/src/pages/PropertySitemap.vue` Vue property sitemap
- `client/scss/` CSS framework
- `server/index.ts` process entry
- `data/` content payloads
- `docs/` guides; geo ids and sync: [geo-data.md](geo-data.md); verified SOA contracts: [api/README.md](api/README.md); user service (accounts, leads; not verified): [api/user.md](api/user.md); local school data, sync API and school search: [api/school.md](api/school.md); geo canvas feedback and admin: [geo-canvas-feedback.md](geo-canvas-feedback.md); local POI service (Overture + PostGIS): [poi-service.md](poi-service.md); plain-language search (200 use cases, parser support, gaps): [How people search for property in plain language 200 use cases.md](How%20people%20search%20for%20property%20in%20plain%20language%20200%20use%20cases.md); open-data sync for geo, school and POI (school id rule): [open-data-sync.md](open-data-sync.md)
- [geo-search-mindmap.md](geo-search-mindmap.md): geo search mind maps, one per slide. Live deck: `/about/geosearch`
- [geo-search-presentation.md](geo-search-presentation.md): talk page requirements, slide content, and handoff for `/about/geosearch`
- `test/` tests

Every config name and what an empty value does: [config.md](config.md).

Deploy to llmwikil.com (NAS and Cloudflare Tunnel): [nas-deploy.md](nas-deploy.md).

Open work is listed in [change-list.md](change-list.md).

System integration project (SOA isolation, links, geo, API base, account, workflows; partly built): [integration/README.md](integration/README.md).

Storybook on GitLab (S3 and CloudFront, not App Runner): [storybook-ci.md](storybook-ci.md).
