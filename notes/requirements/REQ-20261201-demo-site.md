# REQ-20261201-demo-site: Real-estate demo site on vue-cui (generality test)

| Field        | Value                                                                                                                                                                                     |
| ------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Status       | in-progress (P1, P2, P4 built; P3 built except Google login, claim home, homeowner)                                                                                                       |
| Owner (dev)  | application-developer + component-developer                                                                                                                                               |
| Requested by | user                                                                                                                                                                                      |
| Branch / PR  | `master` (per repo rule)                                                                                                                                                                  |
| Release      | —                                                                                                                                                                                         |
| Related docs | `docs/README.md`, `docs/server.md`, `docs/routes-reference.md`, `docs/soa-api.md`, `docs/listing-data-pipeline.md`, `docs/change-list.md`, `server/routes/README.md`, new `docs/api/*.md` |

## Why

Test that the vue-cui library can build a full real-estate site. We model the content structure of a reference site (`REFERENCE_SITE_URL` in `.env.local`), not its brand or exact UI, with our own components and our geo-based paths, on top of the existing upstream services.

## Scope

- In: P1 Home, geo search, property detail; P2 market trends; P3 auth (password, sign-up, reset, email OTP / link, SMS OTP, Google), profile, favorites, saved search, hot lead, claim home + homeowner dashboard, raw tracking events.
- Out: agents, rentals, mortgage rates pages, blog, home-value search page, Apple login, lead vetting.

## Requirements

One ticket per line; details in Design §17.

- [x] DS-01 (P0): Requirement + decisions record
- [x] DS-02 (P0): Verify P1/P2 APIs + API docs
- [x] DS-03 (P0): Env, config, fetch hardening, `location=` fix
- [x] DS-04 (P0): SCSS: scroll row, shared skeleton, grid bugs (map split moved to DS-18)
- [x] DS-05 (P0): Header menu: Home / Document / Trends / Homeowner
- [x] DS-10 (P1): `/` → Home routing + page kinds
- [x] DS-11 (P1): Home page
- [x] DS-12 (P1): Geo id lookup (city / zip → cityId, countyId)
- [x] DS-13 (P1): Market fetch + mapper + FAQ / price-link text
- [x] DS-14 (P1): Search SSR sections: market, price links, FAQ, nearby
- [x] DS-18 (P1): Search map + list split view (from DS-04 / DS-14)
- [x] DS-15 (P1): "More" loading + search schools
- [x] DS-16 (P1): Detail "more": schools, places, market, nearby homes
- [x] DS-17 (P1): P1 review + perf gate (user sign-off 2026-12-01: no blocking issue)
- [x] DS-19 (P1): P1 follow-ups from the sign-off (subtasks, later)
  - [x] DS-19.1 (comp): nearby card rows (`.flex.scroll-x`): space above and below the cards, so the hover animation is not clipped by the scroll container
  - [x] DS-19.2 (comp + app): group pin click → list of properties as horizontal cards (image left, info right). Needs an `Article` extension: modifier class `article horizontal` (base change, user asked for it); the map group sheet renders `Article` with it
  - [x] DS-19.3 (app): listing nav: breadcrumb always on the left of the bar (filter + Map / List on the right) in every view
  - [x] DS-19.4 (comp): `.map-marker` CSS: fill the missing state rules (`--pin-scale` per state); color and background follow the standard component pattern (`color: var(--color)`, `background: var(--color-bg)`) instead of one-off colors
- [x] DS-20 (P2): Trends route + loader (route order ×4)
- [x] DS-21 (P2): Trends page (tiles, CSS bars, nearby cities)
- [ ] DS-22 (P2): P2 review (awaiting user review)
- [ ] DS-30 (P3): Verify user / AVM APIs + docs
- [x] DS-31 (P3): Base: Textbox, validation rules, Header user
- [x] DS-32 (P3): Security base (session, logs, Origin, rate limit, guards)
- [x] DS-33 (P3): Session user, SSR gate, store, `me` / logout
- [x] DS-34 (P3): Sign-in dialog: password + sign-up
- [x] DS-35 (P3): Forgot / reset password
- [x] DS-36 (P3): Email OTP + magic link
- [x] DS-37 (P3): SMS OTP
- [ ] DS-38 (P3): Google login
- [x] DS-39 (P3): Account page + profile
- [x] DS-40 (P3): Favorites
- [x] DS-41 (P3): Saved search (signed-in)
- [x] DS-42 (P3): Hot lead form
- [ ] DS-43 (P3): Claim home
- [ ] DS-44 (P3): Homeowner dashboard (AVM)
- [x] DS-45 (P3): Fix `add-ga-event` skill (bus namespace)
- [x] DS-46 (P3): Raw tracker + `/api/track` + events
- [ ] DS-47 (P3): P3 security review + sign-off
- [x] DS-60 (P4): Geo sync design: local ↔ geoarea field and match rules
- [x] DS-61 (P4): Sync script: add upstream ids to local geo data
- [x] DS-62 (P4): Geo ids from local data (no geoarea call on pages)
- [x] DS-63 (P4): States and geo lists from local data
- [x] DS-64 (P4): Remove runtime geoarea dependency
- [x] DS-65 (P4): P4 review + refresh routine (decided: one-time sync, data frozen; no refresh)
- [ ] DS-50 (P1/P2/P3/P4): Docs sync + close REQ (per phase). P1, P2, P4 docs done 2026-12-01; team-config edits proposed in `notes/decisions.md`; P3 open

## Acceptance criteria

- [ ] AC1 `npm test`, `npm run lint`, `npm run build:vite`, `npm run build:lib` green after each phase.
- [ ] AC2 SSR HTML of `/`, `/property/tx/austin`, `/property/tx/78744`, a detail URL and `/property/trends/tx/austin` contains H1, links and summary numbers without JS.
- [ ] AC3 Upstream down → page still 200, only the side section hidden; log line has requestId + masked curl.
- [ ] AC4 Lighthouse CLS < 0.1 on search and detail, mobile and desktop.
- [ ] AC5 P3 security tests in Design §16 pass; no PII in logs, tracking or SSR state.
- [ ] AC6 No brand names, hosts or local paths in the repo (Design §20).

For human verification (look and feel, interaction):

- [ ] Skeleton → loaded with no layout jump; map / list split; scroll row; trend bars.
- [ ] Forms: label outside or placeholder only (Design §19); errors readable on mobile.

## Design and decisions

The reviewed design (draft v10). Later sections override earlier ones (§13, §16, §18, §19, §20 record the review changes).

### 0. Principles (user)

- Follow existing code style. Simple, clear, high reuse, short plain names.
- **Occam's razor:** no new entity unless required. Every new file has a "why" (§8.1).
- APIs: reuse what the code already calls first.
- Layout: `_section.scss`, `_grid.scss`, `_flex.scss`, `_panel.scss`; any extension → ask user (§11).
- Business components: no Storybook, in `client/src/pages/`. New base component → ask user first. **This plan adds no base component.**

### 1. Context

Prove vue-cui can build a full site. Model the **content structure** of the reference site (`REFERENCE_SITE_URL` in `.env.local`) (not 1:1, no brand). Our components, our geo paths. One aggregated payload per page; below-fold non-SEO data loads after hydration, without CLS.

### 2. Pages and sections

**SSR** = in first HTML. **More** = loaded after mount via one `more` call per page; height reserved in CSS.

#### 2.1 Home `/` (new) — zero upstream calls

| Section                         | Load       | Data                                                    | Build with                                                                 |
| ------------------------------- | ---------- | ------------------------------------------------------- | -------------------------------------------------------------------------- |
| Hero + location search          | SSR        | existing `/api/geo` autocomplete                        | `.section` + `.flex.vertical.center.middle` + `Textbox` + `v-autocomplete` |
| Value blocks, guides            | SSR static | `data/comps/home.js`                                    | `.grid.grid-xs-1.grid-md-2` + `.panel`                                     |
| Popular cities + homes by state | SSR        | `data/comps/home.js` list + local `getStatesForSitemap` | **one** `Sitemap`, two groups (one `<h1>`)                                 |

#### 2.2 Geo search `/property/:geoPath` (extend; city / zip / nbhd)

Search results need a sign-in (`56d5852`). Signed out, the page renders without listings and the search APIs answer 401 `login_required`. Detail pages stay public. See `docs/routes-reference.md`.

| Section                               | Load   | Data                                                                               | Build with                                     |
| ------------------------------------- | ------ | ---------------------------------------------------------------------------------- | ---------------------------------------------- |
| Breadcrumb, filter, H1, sort, list p1 | SSR    | existing                                                                           | existing                                       |
| Map + list split (desktop)            | client | existing                                                                           | `Map`; `.view-map` layout (G3)                 |
| Market tiles + price links + FAQ      | SSR    | marketstatistics `dpp-data3`                                                       | `Market.vue`, `.flex.wrap` links, `v-collapse` |
| Nearby cities / ZIP codes             | SSR    | local geo data by lat / lng (`getNearbyCityLinks`) + local `getZipcodesForSitemap` | `Sitemap` groups                               |
| Schools                               | More   | school `cities/{id}/schools/sortable`                                              | `List`                                         |
| State / county pages: unchanged.      |

#### 2.3 Property detail (extend)

| Section                                                  | Load | Data                                                                                                  | Build with                     |
| -------------------------------------------------------- | ---- | ----------------------------------------------------------------------------------------------------- | ------------------------------ |
| Gallery, price, facts, description, open houses, history | SSR  | existing (`Detail`)                                                                                   | existing                       |
| Schools that serve this home                             | More | existing `assignedSchools`                                                                            | `List`                         |
| Nearby places (restaurants / grocery / parks / cafes)    | More | poi `categoryids/2,3,5,6`                                                                             | `v-tab` + `List`               |
| Area market                                              | More | `dpp-data3`                                                                                           | `Market.vue`                   |
| Nearby for sale / sold                                   | More | existing `getNearbyForSaleHouseByLocation` / `getNearbySoldHouseByLocation` + existing article mapper | `Article` in a scroll row (G2) |

#### 2.4 Market trends `/property/trends/:state/:place` (new, P2) — all SSR

| Section                                                                        | Data                                  | Build with                                         |
| ------------------------------------------------------------------------------ | ------------------------------------- | -------------------------------------------------- |
| H1 + tiles                                                                     | `dpp-data3`                           | `Market.vue`                                       |
| Trend bars (list price, DOM, $/sqft, inventory; 6 months; city / county / zip) | same call                             | `.dict` + width var (CSS bars, no chart component) |
| Nearby cities links                                                            | local geo data (`getNearbyCityLinks`) | `Sitemap`                                          |
| CSS bars are tiny HTML → no async, no CLS.                                     |

#### 2.5 Out of scope

Agents, rentals, mortgage rates / calculator, blog, home-value search page, school / neighborhood pages, Apple login. (Auth, account, leads, tracking → **P3, §14**; claim home + homeowner → **P3, §15**.)

### 3. API selection (reuse first; verified on stage 2026-12-01)

| Need                                                                                                                                                                                                                                     | Endpoint                                                                                                      | Status                                                                                                                      |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| Listings, detail, history                                                                                                                                                                                                                | `nearbysearch/v2`, `mlsPublicRecordAssociations/url`, `histories`                                             | existing                                                                                                                    |
| Nearby for sale / sold                                                                                                                                                                                                                   | `getNearbyForSaleHouseByLocation`, `getNearbySoldHouseByLocation`                                             | existing; **fix:** send `location=lat,lng` inside the function (`api.soa.property.ts:803`; also affects `searchHouse` :739) |
| Nearby cities                                                                                                                                                                                                                            | geoarea `/city/{id}/nearbycities`                                                                             | existing                                                                                                                    |
| Nearby ZIPs, states                                                                                                                                                                                                                      | local CSV helpers `getZipcodesForSitemap`, `getStatesForSitemap`                                              | existing, no SOA                                                                                                            |
| Assigned schools                                                                                                                                                                                                                         | school `assignedSchools`                                                                                      | existing                                                                                                                    |
| **Geo ids** (city / county)                                                                                                                                                                                                              | geoarea `GET /citybaseurl/{city-st}/city` → `id`, `countyId`; `GET /postalcodes/{zip}` → `cityId`, `countyId` | **new**, cached in memory (ids never change)                                                                                |
| City schools                                                                                                                                                                                                                             | school `GET /cities/{id}/schools/sortable?page=1&size=5&type=PUBLIC&sort=RATING&order=DESC`                   | **new** (page starts 1; UPPERCASE enums)                                                                                    |
| Market                                                                                                                                                                                                                                   | marketstatistics `GET /dpp-data3/{cityId}/{zip}/{nbhdId}/{countyId}/6`                                        | **new**; one call = city + county + zip + nbhd × 6 months                                                                   |
| Places                                                                                                                                                                                                                                   | poi `GET /latlng/{lat},{lng}/radius/1/categoryids/2,3,5,6/places`                                             | **new**; meters → mi, dedupe, 5 per tab                                                                                     |
| **Total new: 5 endpoints, 2 new services (marketstatistics, poi).** Neighborhood id for nbhd pages / detail: step 2 verifies `dpp-data3` with `0` placeholder; if needed, add geoarea `match/.../neighborhood`.                          |
| Not used: `topnearby*`, `listingCount`, `v2/summary`, `market-snapshot-data`, `schoolDistricts`, `*-monthly-data-v2`, AVM, agent-service, user, attribute, mortgage-data, publicrecord, demographics, swagger handlers for new services. |

### 4. Server design

- `server/config.ts`: + `marketstatisticsApiDomain`, `poiApiDomain`. `.env.local` (not committed): stage hosts + `MARKETSTATISTICS_API_DOMAIN`.
- `server/controllers/realestate.ts`: `fetchFromSoa` + `fetchFromGeoarea` get a timeout (`AbortSignal.timeout`, one constant); strip control chars **before** `JSON.parse`. Still `null` on error → section hidden, page never 500.
- New service files export fetch functions only (precedent: `getSchoolBaseInfo` in `api.soa.school.ts`); **no router mount, no swagger handler**: `server/routes/api.soa.market.ts`, `server/routes/api.soa.poi.ts`. Geo id lookups go into `api.soa.geoarea.ts`; city schools into `api.soa.school.ts`.
- Page data: extend `property` config (`server/controllers/property.ts`); add `home`, `trends` configs next to the sitemap configs (same pattern). Calls run with `Promise.all` after the id lookup.
- Routes in `server/routes/api.ts`:
  - `GET /api/property/detail/:prId/more` → `{ schools, places, market, nearby }` (one listing lookup). Next to `:144`.
  - `GET /api/property/search/:geoPath(*)/more` → `{ schools }`. **Before** `:320` and `:385`.
  - Trends JSON for client nav: copy the sitemap regex route (`:293`) → returns `state.uiData`.
  - `Cache-Control: public, max-age=300` on `more`.
- SSR: `server/index.ts` — `isDocument` only `/document` (`:89`); home + trends branch (`:95-100`); title fallback (`:134`); log line (`:163`). No `vite.config.ts` change (dev `:3000` already handles `/`, `:61`).
- SSR state: new fields in `toPageState` page object (`propertyPageState.ts:164-186`) + `store.ts` `PropertyState` / `emptyState` / `applyUi`. (`uiData` already spreads `...ui.data`.)

### 5. Data contracts (pure mappers, unit-tested with inline fixtures)

```ts
// helpers/market.ts (new domain)
type MarketTrend = {
	months: string[];
	lines: {
		name: string;
		listPrice: number[];
		dom: number[];
		pricePerSqft: number[];
		inventory: number[];
	}[];
};
// tiles = last month of the first line; change = first vs last month. No second type.
// price links + FAQ: text templates in data/comps/market.js, filled by helpers/market.ts.
// helpers/property.ts (extend): schools → ListUiModel; places → { title, list: ListUiModel }[]
```

Nearby links reuse the existing sitemap group shape. SSR state keeps mapped data only (never raw POI 128KB / search 355KB).

### 6. "More" loading without CLS

- **One call per page:** `store.loadMore(url)` (same shape as `loadPage`, `store.ts:120`) → fields `more` (data) + `moreState` (`'loading'|'loaded'|'empty'|'error'`).
- **Trigger:** `onMounted` in the page (after hydration). No observer, no directive change. SSR and first client render both start at `loading` → no hydration mismatch.
- **Markup:** `<section class="section more" :class="moreState">` + `.panel.outline` + `.skeleton`.
- **Reserved height in CSS only:** each section class sets `--section-min-height`; one rule `.section.more { min-height: var(--section-min-height) }`, kept in every state.
- **States = classes** (charter §2): `.loading` skeleton → `.loaded` fade-in → `.empty` short message in same height → `.error` retry `.btn`.
- Images in cards keep `ratio` on `v-lazyload`.
- In-app detail navigation: page calls `loadMore` again on `prId` change.

### 7. Layout (component-developer owns all scss)

Covered by partials: `.section`, `.grid.grid-{bp}-{n}`, `.flex.*`, `.panel` / `.panel.outline`, `.dict`.

| #   | Need                                                       | Plan                                                                                                                                                                                        | Approval                     |
| --- | ---------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------- |
| G2  | scroll row for nearby homes                                | move existing row (`client/src/pages/Property.scss:258-275`) into `.flex.scroll-x` in `_flex.scss`; property page reuses it                                                                 | **partial extension → user** |
| G3  | search map + list split                                    | `&.view-map` next to `&.view-detail` in `client/src/pages/Property.scss:243` (page file, class already set at `Property.vue:143`)                                                           | page scss, FYI               |
| S1  | skeleton                                                   | move detail shimmer (`client/src/pages/Property.scss:121-135,198`) into one shared `.skeleton` (theme colors, `--section-min-height`); replace unused `_skeleton.scss`, load in `base.scss` | **shared partial → user**    |
| G5  | trend chart                                                | CSS bars with `.dict` + width var                                                                                                                                                           | no new component             |
| B1  | bug: `.wrap-lg` uses `$screen-md-min` (`_grid.scss:253`)   | fix                                                                                                                                                                                         | **user**                     |
| B2  | bug: `.grid-xl-*` uses `$screen-lg-max` (`_grid.scss:205`) | `$screen-xl-min`                                                                                                                                                                            | **user**                     |

### 8. File plan

#### 8.1 New (why)

| File                                                                                                                            | Why                                                |
| ------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------- |
| `client/src/pages/Home.vue`                                                                                                     | new page                                           |
| `client/src/pages/PropertyTrends.vue`                                                                                           | new page (P2)                                      |
| `client/src/pages/Market.vue`                                                                                                   | used 3× (search, detail, trends)                   |
| `server/routes/api.soa.market.ts`                                                                                               | new SOA service                                    |
| `server/routes/api.soa.poi.ts`                                                                                                  | new SOA service                                    |
| `helpers/market.ts`                                                                                                             | new domain mapper                                  |
| `data/comps/home.js`                                                                                                            | home static content (pattern `footer.js`)          |
| `data/comps/market.js`                                                                                                          | FAQ / price-link text (content belongs in `data/`) |
| `test/market.test.js`                                                                                                           | mapper tests                                       |
| `docs/api/marketstatistics.md`, `docs/api/poi.md`                                                                               | new upstreams                                      |
| `notes/requirements/REQ-20261201-demo-site.md`                                                                                  | requirement                                        |
| No new base component, directive, composable or route file. Schools / places / nearby homes are inline with `List` / `Article`. |

#### 8.2 Modify

| Owner | File                                                                                                                                                                                       | Change                                                                                    |
| ----- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------- |
| app   | `.env.local`, `server/config.ts`                                                                                                                                                           | 2 domains                                                                                 |
| app   | `server/controllers/realestate.ts`                                                                                                                                                         | timeout ×2; control-char strip                                                            |
| app   | `server/routes/api.soa.property.ts`                                                                                                                                                        | `location=` fix                                                                           |
| app   | `server/routes/api.soa.geoarea.ts`                                                                                                                                                         | city / zip id lookups + cache                                                             |
| app   | `server/routes/api.soa.school.ts`                                                                                                                                                          | `getSchoolsByCityId`                                                                      |
| app   | `server/controllers/index.ts`, `server/controllers/property.ts`                                                                                                                            | `home`, `trends` configs; property adds market + nearby                                   |
| app   | `server/utils/propertyPageState.ts`                                                                                                                                                        | trends branch; home / trends loaders; page fields                                         |
| app   | `server/index.ts`                                                                                                                                                                          | `/` Home; trends branch; title; log                                                       |
| app   | `server/routes/api.ts`                                                                                                                                                                     | 2 `more` routes + trends JSON route, ordered                                              |
| app   | `helpers/property.ts`                                                                                                                                                                      | schools, places mappers                                                                   |
| app   | `helpers/routes/propertySpaRoutes.ts`                                                                                                                                                      | trends before geo regex                                                                   |
| app   | `client/src/router.ts`                                                                                                                                                                     | `/` → Home; trends before `property-geo`                                                  |
| app   | `client/src/store.ts`                                                                                                                                                                      | kinds `home`, `trends`; new fields; `more`, `moreState`, `loadMore`                       |
| app   | `client/src/pages/Property.vue`                                                                                                                                                            | new sections                                                                              |
| comp  | `client/src/components/headerModel.ts`                                                                                                                                                     | menu Home `/`, Document `/document`                                                       |
| comp  | `client/src/pages/Property.scss`, `_flex.scss`, `_grid.scss`, `_skeleton.scss`, `base.scss`                                                                                                | §7 (approved only)                                                                        |
| app   | tests: `property.get`, `uiData`, `propertySpaRoutes`, `vue-ssr-property`, `property` helpers                                                                                               | §10                                                                                       |
| docs  | `docs/README.md`, `server.md`, `routes-reference.md`, `soa-api.md`, `listing-data-pipeline.md`, `change-list.md`, `server/routes/README.md`; `CLAUDE.md`, skills `local-dev`, `perf-audit` | `/` is Home; new services (team config → `notes/decisions.md` entry with approvals first) |

### 9. Workflow

| Step                      | Owner                                 | Output                                                                                            | Gate              |
| ------------------------- | ------------------------------------- | ------------------------------------------------------------------------------------------------- | ----------------- |
| 0                         | user                                  | approve this doc + §11                                                                            | start             |
| 1                         | docs-maintainer                       | REQ file; decisions entries (incl. team-config edits)                                             | —                 |
| 2                         | api-specialist                        | `docs/api/*.md`; verify `dpp-data3` with `0` zip/nbhd; nbhd id source                             | id source settled |
| 3a                        | component-developer                   | `headerModel.ts`; approved scss (§7)                                                              | user list         |
| 3b                        | application-developer                 | config, timeouts, `location=` fix (+ regression test), id lookups, new fetch fns, mappers + tests | `npm test` green  |
| 4                         | application-developer                 | routes (ordered), page state, store, router, Home, Search + Detail sections (P1)                  | 3a + 3b           |
| 5                         | —                                     | `verify` skill + pages load in `local-dev`                                                        | gate              |
| 6                         | application-developer                 | Trends (P2) → repeat 5                                                                            | —                 |
| 7                         | code-reviewer → ui-ux-designer → user | logic / perf; visual; sign-off                                                                    | —                 |
| 8                         | docs-maintainer                       | docs sync; close REQ                                                                              | —                 |
| 3a and 3b share no files. |

### 10. Verification

- Tests: mappers (empty / missing values, meters → mi, dedupe, last-month tiles); `more` routes (unknown geo → empty, bad prId → 404); route order (`/property/trends/tx/austin` → trends, `/property/tx/austin` → geo, `/property/search/x/more`); SSR markup has `.more.loading`; SSR state size bound; `fetchFromSoa` timeout + control-char strip; `location=` regression.
- `npm test`, `npm run lint`, `npm run build:vite`; grep `dist/server/entry-server.js` for new sections. (`build:lib` only if `headerModel.ts` / lib touched → yes, run it.)
- `npm run dev`: `/`, `/property/tx/austin`, `/property/tx/78744`, a detail URL, `/property/trends/tx/austin`. `curl` HTML: one H1, market tiles, nearby links, FAQ. "More" sections fill after load; in-app detail navigation refills. Bad upstream domain → page 200, section hidden, log has requestId + curl.
- Lighthouse: CLS < 0.1 on search + detail, mobile + desktop.
- Human: skeleton → fade-in with no jump; map / list split; scroll row; trend bars.

### 11. Decisions for the user (recommended first)

Decided 2026-12-01 by the user: all 5 recommended options (first option of each).

1. G2 `.flex.scroll-x` in `_flex.scss` **/** keep page-local in `client/src/pages/Property.scss`.
2. S1 shared `.skeleton` from the detail shimmer (replaces unused `_skeleton.scss`) **/** keep shimmer page-local.
3. B1 + B2 grid bug fixes now **/** separate task.
4. "More" trigger: after mount **/** on scroll (adds an IntersectionObserver).
5. Trend chart: CSS bars **/** new base `Chart` component.

### 12. Open questions (external)

- `dpp-data3` with missing zip / nbhd (city pages): placeholder value? (step 2)
- `*-monthly-data-v2` enums (owner team) — only if > 6 months history wanted.
- Stage market data quality (snapshot 1-month change always 0%) — not used now.

### 13. Review log (what changed after team review)

- Cut: `useSection.ts` → store `loadMore` (charter §2); `v-lazyload:enter` (image-only directive) → after-mount load; `Schools.vue` → `List`; separate `Market` type; `vite.config.ts` `/` proxy (would hijack assets); market/poi router mounts + swagger; `fetchStatesFromGeoarea` on Home; 4 detail section routes → one `more`; trends async charts → SSR CSS bars.
- Added: geo id lookups (getGeoByPath has names only); timeout on both fetch fns; route-order rules; second `Sitemap` → one with groups (single H1); text templates in `data/`; tests list.
- Corrected: scss bug lines (`_grid.scss:205,253`); `.flex.vertical` gap is intentional (dropped).

### 14. P3 — Auth, account, leads, raw tracking

User scope: password login, sign-up, forgot password, email OTP / magic link, Google login, SMS OTP, profile update, favorites, saved search, hot lead, raw tracking events (GA mapping later).

#### 14.1 What exists (reuse)

- Session: `express-session` + capped `memorystore` (`server/middleware/session.ts`), already keeps `history`, `landingUrl`, `viewCount` (useful for leads). No user code anywhere. `userApiDomain` in `server/config.ts:28` unused.
- Event bus `client/js/core/event.js` (`emit` / `on`, `name.namespace`); `emitPhase.ts`. GA design in `.claude/skills/add-ga-event/SKILL.md`: components emit `track.<component>` `{ event, params }`, one client adapter subscribes; snake_case `<object>_<action>`; no PII.
- Forms: `v-form` (collects fields, validates `[data-validation]`), `v-validation` (`required|email|phone`), `v-dialog` (native `<dialog>`), `Textbox`.
- No security middleware (no helmet / CSRF / rate limit).

#### 14.2 User service endpoints (stage swagger; only what we use)

| Flow                                                                                                           | Endpoint                                                                                                                                   | Body / result                                                     |
| -------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------- |
| Password login                                                                                                 | `POST /authentication`                                                                                                                     | `UserForm{email,password}` → `UserAuthenticationView`             |
| Sign-up                                                                                                        | `POST /users`                                                                                                                              | `UserForm{email,password,firstName,lastName}` → `UserView`        |
| Forgot password                                                                                                | `PUT /email/reset-password` → `PUT /tokens/{token}/password`                                                                               | email → token link → new password                                 |
| Email OTP / magic link                                                                                         | `POST /email/otp` → `POST /email/otp/verify` or `/email/otp/token/verify`                                                                  | `{email, returnUri}` → `{authenticated, baseUserInfo: UserView}`  |
| SMS OTP (login)                                                                                                | `POST /phone/otp` → `POST /phone/otp/verify`                                                                                               | sends to the user's verified phone                                |
| Phone verify (profile)                                                                                         | `POST /users/{id}/phone` → `/users/{id}/phone/verify`                                                                                      |                                                                   |
| Google                                                                                                         | `POST /social/secure/login/v2` `{socialType:'google', accessToken}` → `GET /users/{id}/info`                                               | upstream verifies token                                           |
| Profile                                                                                                        | `GET /users/{id}/info`, `PUT /users/{id}`                                                                                                  |                                                                   |
| Favorites                                                                                                      | `GET /users/{id}/favorites`, `PUT /users/{id}/favorites` `{propertyId, enabled}`                                                           |                                                                   |
| Saved search                                                                                                   | `POST /users/{id}/saved-searches` (guest: `POST /email/{email}/saved-searches`), `GET /users/{id}/saved-searches`, `DELETE .../{searchId}` |                                                                   |
| Hot lead                                                                                                       | `POST /hotleads`                                                                                                                           | `HotLeadWithCustomDimensionForm` (contact + property + `consent`) |
| Not used: Apple, legacy `/social/login`, CRM password, financial profile, questionnaires, drip, bulk / delete. |

#### 14.3 Server

- **Upstream calls in `server/routes/api.soa.user.ts`** (fetch functions only, same split as other services); **app routes in `server/routes/api.user.ts`** (thin router at `/api/user`). Session is the only source of `userId` (never from the client).
- Session holds `user = { id, firstName, email }` only. Login success → `req.session.regenerate` then set `user`. Logout → `destroy`.
- Routes (JSON):
  - `POST /login` · `POST /signup` · `POST /logout` · `GET /me`
  - `POST /password/forgot` · `POST /password/reset`
  - `POST /otp/email` · `POST /otp/email/verify` · `GET /otp/link?token=` (verify → session → redirect to `returnUri`, same-origin only)
  - `POST /otp/phone` · `POST /otp/phone/verify`
  - `POST /google`
  - `PUT /profile` · `GET /favorites` · `PUT /favorites` · `GET /searches` · `POST /searches` · `DELETE /searches/:id`
  - `POST /lead` (guest or user; server adds `landingUrl`, property fields from listing, timezone)
- **Security (minimum):** cookie `httpOnly`, `sameSite: 'lax'`, `secure` in prod; mutating routes require `Content-Type: application/json` (blocks simple-form CSRF); 401 when no session for user-only routes; upstream errors map to short messages (no raw upstream text).
- **Logging:** user routes never log body, email, phone, code, password, token; `fetchFromSoa` curl capture masks the body for the user service.
- SSR: `user` (id, firstName) + `favorites` ids go into page state → header and hearts render right on first paint (no flash). Pages with a user are `Cache-Control: private`.
- Config: `userApiDomain` (exists) + `GOOGLE_CLIENT_ID` (new env).

#### 14.4 Client

- Store (`client/src/store.ts`): `user`, `favorites: string[]`; actions `login(method, payload)`, `logout`, `toggleFavorite(id)`, `saveSearch()`, `sendLead(form)` — all through one `post(url, body)` helper inside the store.
- **Sign-in dialog** (business, `client/src/pages/SignIn.vue`, one per app, opened from header / heart / save search): one `<dialog>` + `v-form`; steps are CSS state classes on the dialog (`.step-email` → `.step-password` | `.step-code` → `.step-signup` → `.step-done`; `.step-forgot`, `.step-reset`). JS only switches the class. Google button = Google Identity Services script, loaded only when the dialog opens.
- Magic link / reset link land on any page with `?reset=<token>` → dialog opens at `.step-reset`. No extra page.
- **Account page** `/account` (`client/src/pages/Account.vue`, new): profile form, favorites (`Result` with saved listings), saved searches (`List`). Redirects to `/` + dialog when logged out.
- Favorites: heart toggle on listing cards and detail. Saved search: button in the search toolbar (saves current URL + filter).
- Hot lead: "Request info" form in the detail aside (G4-like aside already exists in `.view-detail`) with consent text; prefilled when logged in.

#### 14.5 Raw tracking (GA mapping later)

- Components and pages emit on the existing bus: `emit('track', { component, event, data })`. (`emit('track.x')` does not reach `on('track')`, `event.js:72-84`; same bug in the `add-ga-event` skill → fix it, team config needs approvals.)
- One client subscriber `client/src/lib/track.ts` (the adapter the skill already plans; first subscriber = raw sink, GA = later second subscriber or server mapping): batches events, sends with `navigator.sendBeacon('/api/track')` on interval / `pagehide`.
- Server `POST /api/track` (in `server/routes/api.ts`): validates names / size, adds `ts`, `requestId`, anonymous session id, `userId` if logged in; writes one JSON line per event to the log (`logStep('track', …)`), ready for a log pipeline. No storage added now.
- Raw event shape: `{ event: 'favorite_add', ts, page: { kind, path }, data: { propertyId, … } }`. **No PII** (no email / phone / name / address / free text).
- Event list v1: `page_view`, `search_submit`, `filter_change`, `listing_click`, `map_pin_click`, `photo_view`, `section_loaded`, `share_click`, `favorite_add`, `favorite_remove`, `search_save`, `lead_submit`, `signin_open`, `signin_success {method}`, `signup_success {method}`, `otp_send {channel}`, `password_reset`, `profile_update`, `logout`.
- GA mapping later: one table `raw event → GA event + params` in one file; nothing else changes.

#### 14.6 Base-component changes needed (each needs your OK; all backward compatible)

| Change                                                                                                                                                                                                                                                                            | Why                           |
| --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------- |
| `Textbox`: widen `type` to `input/textarea/password/email/tel`; `inheritAttrs:false` + `$attrs` on the input (`name`, `autocomplete`, `inputmode`); forward `validation` (today `v-form` can't read `name`, `form.ts:20`; `v-validation` binds the root div, `validation.ts:120`) | every form; **blocks P3**     |
| `v-validation`: rules `password` (min length) and `code` (6 digits)                                                                                                                                                                                                               | login / OTP forms             |
| `HeaderUiModel`: optional `user` (`{ name, href }`) and `signIn` action                                                                                                                                                                                                           | header sign-in / account link |
| ~~`Article` `favorite`~~ **cut**: Article already has a heart (`toggleStatus`, `toggleStyle:'heart'`, `toggle` emit, `Article.vue:58-66`); page tracks on `@toggle`                                                                                                               | reuse                         |
| No new base component: steps = CSS state classes in `SignIn.vue` (alternative: new base `Steps` with Storybook)                                                                                                                                                                   | Occam                         |

#### 14.7 Files (P3)

New: `server/routes/api.user.ts`, `client/src/pages/SignIn.vue`, `client/src/pages/Account.vue`, `client/src/lib/track.ts`, `test/user.routes.test.js`, `test/track.test.js`, `docs/api/user.md`, `docs/tracking.md` (event list).
Modify: `server/routes/index.ts` (mount), `server/middleware/session.ts` (cookie flags), `server/controllers/realestate.ts` (mask user body in curl), `server/routes/api.ts` (`/track`), `server/utils/propertyPageState.ts` (user + favorites in state), `server/page/header.ts`, `server/index.ts` (private cache), `client/src/store.ts`, `client/src/router.ts` (`/account`), `client/src/main.ts` (install tracker), `client/src/pages/Property.vue` (heart, save search, lead form), §14.6 base files + stories, `.env.local` (`GOOGLE_CLIENT_ID`).

#### 14.8 P3 workflow and tests

1. api-specialist: verify each §14.2 call on stage with **test accounts you provide** (no account creation without your OK); `docs/api/user.md`.
2. component-developer: §14.6 (after your OK) + story updates.
3. application-developer: `api.user.ts` + session + store + `SignIn.vue` → password, sign-up, forgot / reset, email OTP + link → SMS OTP → Google.
4. application-developer: account page, favorites, saved search, hot lead.
5. application-developer: tracker + `/api/track` + events from P1/P2 pages.
6. code-reviewer (security focus: session fixation, open redirect on `returnUri`, PII in logs / tracking, 401s) → human sign-off.
   Tests: route tests with a stubbed user service (login ok / bad password / 429, session regenerate, logout, 401 without session, `returnUri` same-origin only, lead fields, no PII in logs); tracker batches + drops PII keys; SSR state carries `user` without email.

#### 14.9 P3 decisions for you (recommended first)

1. Sign-in steps: CSS state classes in one dialog **/** new base `Steps` component.
2. Raw sink: JSON log lines now **/** a store (file / DB / queue).
3. Rate limit: add in-memory limits (OTP send / verify, login, forgot, lead) **/** rely on upstream 429.
4. §14.6 base changes: approve all **/** per item.

#### 14.10 P3 open questions (external)

- Google OAuth client id for stage (`GOOGLE_CLIENT_ID`) and allowed origin `localhost:3000`.
- Stage test accounts (email with inbox access, phone with SMS) for OTP flows.
- `POST /hotleads`: which `hotLeadType` / `cta` values, and consent text owner.
- Does the user service expect our `returnUri` / `redirectUri` on an allow-list?

### 15. P3 — Claim home + homeowner dashboard

Reference: home-page "Claim my home" block and `/homeowner/` (logged out: address entry + 3 value blocks; logged in: value, change since purchase, past-year change, equity, monthly savings).

#### 15.1 Page `/homeowner` (new, `client/src/pages/Homeowner.vue`)

| State                        | Sections                                                                                                                                                         | Data                                            |
| ---------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------- |
| Logged out / no claimed home | H1 + address search + 3 value blocks (equity / lower payment / next move)                                                                                        | static `data/comps/home.js`                     |
| Claimed home(s)              | per home: value + range, past-year change, value history bars, equity (value − loan balance), loan edit form, links (homes nearby for sale, sell CTA → hot lead) | user `claimedHomes` + AVM current + AVM history |

- Value history = CSS bars (`.dict` + width var), same as trends (no chart component).
- "Lower your payment / monthly savings" needs a rate source → **not shown** (no rate API in scope; open question).
- SSR for the owner's own data (logged-in, `Cache-Control: private`); no async split needed (small payload).

#### 15.2 Claim flows

- **From detail page:** "Claim this home" button → sign-in dialog if logged out → `POST /api/user/homes` with `propertyId` (known) → go to `/homeowner`.
- **From `/homeowner` or Home block:** address input → address → property lookup (step 2 verifies: property `POST /address-search/v1` or publicrecord address search) → confirm card → claim.
- Remove: `DELETE /api/user/homes/:propertyId`. Loan edit: `PUT /api/user/homes/:propertyId` (amount, rate, term, start date) → re-claim upsert (verify upsert behaviour in step 2).

#### 15.3 Endpoints

| Service                                                                                                             | Endpoint                                                                   | Use                                                    |
| ------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------- | ------------------------------------------------------ |
| user                                                                                                                | `POST /claimedHome` (`ClaimedHomeRequestForm{userId, propertyId, loan*…}`) | claim / update loan                                    |
| user                                                                                                                | `POST /claimedHome/remove`                                                 | remove                                                 |
| user                                                                                                                | `GET /{userId}/claimedHomes?page&pageSize`                                 | dashboard list (`loanUnpaidPrincipalBalance` → equity) |
| avm                                                                                                                 | `GET /publicrecord/currentdata/propertyId?propertyId=`                     | value + range                                          |
| avm                                                                                                                 | `GET /publicrecord/history/{publicRecordId}?months=12`                     | history bars, past-year change                         |
| property                                                                                                            | `POST /address-search/v1` (verify)                                         | address → propertyId                                   |
| Not used: mortgage-data (returns untyped string; claimed-home loan fields are enough), AVM bulk / address variants. |

#### 15.4 Files

- New: `client/src/pages/Homeowner.vue`; `server/routes/api.soa.avm.ts` (new service; fetch functions only); `config.ts` `avmApiDomain` + `.env.local` `AVM_API_DOMAIN`.
- Modify: `server/routes/api.user.ts` (`/homes` routes), `helpers/property.ts` (`mapHomeValue`: value, range, history, change, equity), `client/src/router.ts` (`/homeowner`), `client/src/store.ts` (`homes`), `client/src/pages/Home.vue` (claim block), `client/src/pages/Property.vue` (claim button), `headerModel.ts` menu (Homeowner).
- Tracking events: `home_claim`, `home_remove`, `loan_update`, `homeowner_view`.
- Tests: equity / change math with missing loan or AVM (`null` → section text "not available"), claim routes 401 without session.

#### 15.5 Questions

- `permitAvm:false` on stage listings: OK to show AVM to the owner of a claimed home? (compliance)
- Monthly-savings estimate: skip (recommended) or provide a rate source?
- Address → propertyId: preferred endpoint (step 2 verifies `address-search/v1`).

### 16. P3 review fixes (code-reviewer security + application-developer) — all adopted

**Must-fix before P3 code (security):**

1. `data.logs = getSoaLogs()` (`server/controllers/index.ts:179`) reaches the client in every env → dev only; mask path segments (email, token, ids) in curl capture.
2. Track sink writes its own always-on JSON line (`logStep` drops detail in prod, `realestate.ts:18`). Session id in tracking = HMAC of `sessionID`, never raw.
3. Magic link / reset link: `returnUri` from config (never `Host`); return path kept in session; link lands on a `SignIn.vue` step that POSTs (email scanners can't burn the token); OTP request bound to a session nonce (login CSRF). Entry `?link=<token>` / `?reset=<token>`; token stripped via `history.replaceState`; `Referrer-Policy: no-referrer`; token never saved in `landingUrl`. `GET /otp/link` route **cut** → `POST /otp/email/link`.
4. CSRF: JSON content type **and** `Origin` allow-list on mutating `/api/user/*`. `/api/track`: `sendBeacon` with JSON Blob, `express.json({ limit: '16kb' })` on that route only, rate limited.
5. In-memory rate limits: OTP send per email / IP, OTP verify attempts, login, forgot, lead.
6. No user enumeration: forgot / OTP send always answer "if the account exists, we sent it"; email step does not branch on existence (user picks password or code). Sign-up leak accepted and documented.
7. Guest saved search **dropped** (would subscribe any email) → saved search requires sign-in.
8. Path params (`userId`, `propertyId`, `searchId`) numeric-checked + encoded before upstream concat.
9. Cookie: `httpOnly`, `sameSite:'lax'`, `secure` from `config.mode`. `/api/user/*` → `no-store`; pages with a user → `private, no-store`; CDN must bypass on the session cookie.
10. `session.regenerate` copies `history` / `landingUrl`.
11. Hot lead: consent unchecked by default; server rejects without it; stores consent text version + time.
12. Tracking: per-event allow-list of `data` keys (no search text, no loan amounts, no PII).
    **Later (before prod scale):** `memorystore` → Redis for multi-instance; password reset ends other sessions; Google token type (GIS ID token vs upstream `accessToken`, `aud` check) confirm with owner team.

**Corrections (application-developer):**

- SSR gate is `server/index.ts:88-131`: add `/account`, `/homeowner`; `user` + `favorites` built there for every page; `emptyState` gets `user`, `favorites`, `homes`, `signIn`; `applyUi` never overwrites `user`.
- `v-dialog` opens only from a trigger click (`dialog.ts:29-40`) → `SignIn.vue` calls `showModal()` when store `signIn` is set (heart / save search / claim / link token).
- Spec: SMS OTP send = `{email, redirectUri}`, verify `{email, code}`; email OTP needs `returnUri`, link verify `{token}`; reset step 2 field `password` vs `newPassword` → verify; Google v2 returns `userId` only (`confirmToConnect` case out of scope v1); saved search body `{searchName, savedSearchCriteria, url, checkDuplicate}`; account favorites via `GET /users/{id}/favorite/properties`; claim remove uses `ClaimedHomeRequestForm`; `loanUnpaidPrincipalBalance` read-only; AVM history needs `publicRecordId` = current-value `id`.
- AVM: honor `permitAvm`; label "estimate" + range; "not available" when loan missing or equity negative. Claim has no ownership proof → dashboard is display-only (said in UI copy).
- Store P3 fields: `user`, `favorites`, `homes`, `signIn` + one `post()` helper.
- `docs/tracking.md` cut → event list in `docs/api/user.md`. `api.soa.avm.ts` = fetch functions only; `/homes` routes in `api.user.ts`.

**P3 order (revised):**

1. api-specialist: verify with your test accounts + Google client id → `docs/api/user.md`, `docs/api/avm.md`.
2. component-developer: Textbox + validation + Header `user` (after your OK).
3. application-developer, security base: session flags, log masking, `Origin` check, rate limits, path-param guard.
4. SSR gate + store `user`.
5. `SignIn.vue`: password → sign-up → reset → email OTP + link → SMS → Google.
6. Account, favorites, saved search, hot lead.
7. Claim home + `/homeowner`.
8. Tracker + `/api/track` + events (after `add-ga-event` skill fix is approved).
9. code-reviewer security pass → human sign-off.

**Added P3 tests:** `Origin` / content-type rejects; 429; same reply on forgot / OTP for unknown email; `returnUri` `//evil`, `/\evil`, `https:`; Host injection; link from another session fails; curl path masking + no `logs` outside dev; track Blob parse, size cap, allow-list, hashed sid; `no-store` headers; path-param guard; regenerate keeps `landingUrl`; lead without consent → 400.

### 17. Ticket breakdown (epic DS — demo site)

Size: S ≤ 0.5 day, M ≈ 1 day, L ≈ 2 days. Owner: **app** = application-developer, **comp** = component-developer, **api** = api-specialist, **docs** = docs-maintainer, **rev** = code-reviewer, **ux** = ui-ux-designer. Every ticket ends with the `verify` skill for its scope. "AC" = acceptance criteria.

#### 17.1 Overview

| ID    | Title                                                                                                  | Phase | Owner               | Size   | Depends on                                 |
| ----- | ------------------------------------------------------------------------------------------------------ | ----- | ------------------- | ------ | ------------------------------------------ |
| DS-01 | Requirement + decisions record                                                                         | P0    | docs                | S      | user approval                              |
| DS-02 | Verify P1/P2 APIs + API docs                                                                           | P0    | api                 | M      | DS-01                                      |
| DS-03 | Env, config, fetch hardening, `location=` fix                                                          | P0    | app                 | M      | DS-01                                      |
| DS-04 | SCSS: scroll row, map split, shared skeleton, grid bugs                                                | P0    | comp                | M      | user §11 decisions                         |
| DS-05 | Header menu: Home / Document / Trends / Homeowner                                                      | P0    | comp                | S      | DS-01                                      |
| DS-10 | `/` → Home routing + page kinds                                                                        | P1    | app                 | M      | DS-03                                      |
| DS-11 | Home page                                                                                              | P1    | app                 | M      | DS-10, DS-05                               |
| DS-12 | Geo id lookup (city / zip → cityId, countyId)                                                          | P1    | app                 | M      | DS-02, DS-03                               |
| DS-13 | Market fetch + mapper + FAQ / price-link text                                                          | P1    | app                 | M      | DS-02, DS-03                               |
| DS-14 | Search SSR sections: market, price links, FAQ, nearby                                                  | P1    | app                 | L      | DS-12, DS-13, DS-04                        |
| DS-15 | "More" loading + search schools                                                                        | P1    | app                 | M      | DS-14, DS-04                               |
| DS-16 | Detail "more": schools, places, market, nearby homes                                                   | P1    | app                 | L      | DS-15                                      |
| DS-18 | Search map + list split: Map from listing pins, view toggle, `&.view-map` layout                       | P1    | app + comp          | M      | DS-14                                      |
| DS-17 | P1 review + perf gate                                                                                  | P1    | rev, ux, user       | M      | DS-11, DS-16                               |
| DS-19 | P1 follow-ups: card row hover space, group pin list (horizontal Article), breadcrumb left, map pin CSS | P1    | comp + app          | M      | DS-17                                      |
| DS-20 | Trends route + loader (route order ×4)                                                                 | P2    | app                 | M      | DS-17                                      |
| DS-21 | Trends page (tiles, CSS bars, nearby cities)                                                           | P2    | app                 | M      | DS-20                                      |
| DS-22 | P2 review                                                                                              | P2    | rev, ux, user       | S      | DS-21                                      |
| DS-30 | Verify user / AVM APIs + docs                                                                          | P3    | api                 | M      | test accounts + Google client id from user |
| DS-31 | Base: Textbox, validation rules, Header user                                                           | P3    | comp                | M      | user OK §14.6                              |
| DS-32 | Security base (session, logs, Origin, rate limit, guards)                                              | P3    | app                 | L      | DS-01                                      |
| DS-33 | Session user, SSR gate, store, `me` / logout                                                           | P3    | app                 | M      | DS-32                                      |
| DS-34 | Sign-in dialog: password + sign-up                                                                     | P3    | app                 | L      | DS-30, DS-31, DS-33                        |
| DS-35 | Forgot / reset password                                                                                | P3    | app                 | M      | DS-34                                      |
| DS-36 | Email OTP + magic link                                                                                 | P3    | app                 | L      | DS-34                                      |
| DS-37 | SMS OTP                                                                                                | P3    | app                 | M      | DS-36                                      |
| DS-38 | Google login                                                                                           | P3    | app                 | M      | DS-34                                      |
| DS-39 | Account page + profile                                                                                 | P3    | app                 | M      | DS-34                                      |
| DS-40 | Favorites                                                                                              | P3    | app                 | M      | DS-39                                      |
| DS-41 | Saved search (signed-in)                                                                               | P3    | app                 | M      | DS-39                                      |
| DS-42 | Hot lead form                                                                                          | P3    | app                 | M      | DS-33                                      |
| DS-43 | Claim home                                                                                             | P3    | app                 | M      | DS-39                                      |
| DS-44 | Homeowner dashboard (AVM)                                                                              | P3    | app                 | L      | DS-43                                      |
| DS-45 | Fix `add-ga-event` skill (bus namespace)                                                               | P3    | docs + dev approval | S      | DS-01                                      |
| DS-46 | Raw tracker + `/api/track` + events                                                                    | P3    | app                 | L      | DS-32, DS-45                               |
| DS-47 | P3 security review + sign-off                                                                          | P3    | rev, user           | M      | DS-35…DS-46                                |
| DS-60 | Geo sync design: local ↔ geoarea field and match rules                                                 | P4    | api                 | M      | DS-14                                      |
| DS-61 | Sync script: add upstream ids to local geo data                                                        | P4    | app                 | L      | DS-60                                      |
| DS-62 | Geo ids from local data (no geoarea call on pages)                                                     | P4    | app                 | M      | DS-61                                      |
| DS-63 | States and geo lists from local data                                                                   | P4    | app                 | M      | DS-61                                      |
| DS-64 | Remove runtime geoarea dependency                                                                      | P4    | app                 | S      | DS-62, DS-63                               |
| DS-65 | P4 review + refresh routine                                                                            | P4    | rev, user           | S      | DS-64                                      |
| DS-50 | Docs sync + close REQ (per phase)                                                                      | P1–P4 | docs                | S each | phase review done                          |

**Parallel lanes:** P0: DS-02 ∥ DS-03 ∥ DS-04 ∥ DS-05. P1: DS-10→DS-11 ∥ DS-12 ∥ DS-13, then DS-14→DS-15→DS-16. P3: DS-30 ∥ DS-31 ∥ DS-32 ∥ DS-45, then DS-33→DS-34→(DS-35 ∥ DS-36 ∥ DS-38 ∥ DS-39 ∥ DS-42)→… P4 (independent of P2 / P3): DS-60→DS-61→(DS-62 ∥ DS-63)→DS-64→DS-65. Two writers never share files in a lane.

#### 17.2 Ticket details

**DS-01 Requirement + decisions record** (docs, S)

- Do: `notes/requirements/REQ-20261201-demo-site.md` from this doc (template headings); `notes/decisions.md` entries for §11, §14.9, team-config edits (CLAUDE.md, skills).
- AC: REQ lists phases + ticket ids; every user decision recorded with date.

**DS-02 Verify P1/P2 APIs + docs** (api, M)

- Do: curl stage for `citybaseurl/{city-st}/city`, `postalcodes/{zip}`, nbhd id source, `dpp-data3` with `0` zip / nbhd (city page), `schools/sortable`, poi places; record fields.
- Files: `docs/api/marketstatistics.md`, `docs/api/poi.md`, `docs/api/geoarea-ids.md` (or section in `docs/soa-api.md`), `docs/api/school.md` addition.
- AC: each endpoint has a verified curl + sample fields + quirks; `dpp-data3` placeholder rule written; open questions moved to `notes/open-questions.md`.

**DS-03 Env, config, fetch hardening** (app, M)

- Files: `.env.local` (stage hosts, `MARKETSTATISTICS_API_DOMAIN`), `server/config.ts` (`marketstatisticsApiDomain`, `poiApiDomain`), `server/controllers/realestate.ts` (timeout in `fetchFromSoa` + `fetchFromGeoarea`; strip control chars before `JSON.parse`), `server/routes/api.soa.property.ts` (`getNearbyForSaleHouseByLocation` sends `location=lat,lng`).
- Tests: timeout → `null`; control-char body parses to object; `location=` regression (also `searchHouse` path).
- AC: `npm test` green; existing search page unchanged on `/property/tx/austin`.

**DS-04 SCSS** (comp, M) — only items the user approved in §11.

- Files: `_flex.scss` (`.flex.scroll-x` from `client/src/pages/Property.scss:258-275`), `client/src/pages/Property.scss` (`&.view-map` split; reuse scroll-x; `.section.more` + `--section-min-height`; state classes `.loading/.loaded/.empty/.error`), `_skeleton.scss` (shared shimmer, theme colors) + `base.scss` load; `_grid.scss:205,253` fixes.
- AC: existing detail view looks the same; Storybook unaffected; `build:vite` + `build:lib` green; screenshots for ux review.

**DS-05 Header menu** (comp, S)

- Files: `client/src/components/headerModel.ts:41-45`.
- AC: menu Home `/`, Document `/document`, Property `/property`; Trends / Homeowner added when their pages land (DS-21, DS-44).

**DS-10 `/` → Home routing + page kinds** (app, M)

- Files: `server/index.ts` (`:89` isDocument only `/document`; home branch; title `:134`; log `:163`), `server/controllers/index.ts` (`home` config), `server/utils/propertyPageState.ts` (`loadHomePageState`), `client/src/router.ts` (`/` → Home), `client/src/store.ts` (`PropertyKind` + `home`; new fields in `PropertyState`/`emptyState`/`applyUi`), `docs/routes-reference.md`, `docs/server.md`.
- AC: `/` SSR renders Home with state; `/document` unchanged; `test/uiData.test.js` + `vue-ssr-property.test.js` cover `/`.

**DS-11 Home page** (app, M)

- Files: `client/src/pages/Home.vue`, `data/comps/home.js`.
- Sections: hero + search (`Textbox` + `v-autocomplete`), value blocks, guides (static), one `Sitemap` with groups "Popular cities" + "By state" (`getStatesForSitemap`).
- AC: one `<h1>`; zero upstream calls; works without JS; mobile + desktop.

**DS-12 Geo id lookup** (app, M)

- Files: `server/routes/api.soa.geoarea.ts` (`getCityByBaseUrl`, `getZipcode` + in-memory Map cache), `server/controllers/property.ts` (ids into config payload).
- AC: city / zip / nbhd pages resolve `cityId`, `countyId` (+ zip); cache hit logged with `logStep`; unknown geo → ids `null`, page still 200.

**DS-13 Market fetch + mapper** (app, M)

- Files: `server/routes/api.soa.market.ts` (`getMarketTrend(cityId, zip, nbhdId, countyId)`), `helpers/market.ts` (`MarketTrend`, tiles = last month, change = first vs last, price links, FAQ), `data/comps/market.js` (text templates), `test/market.test.js`.
- AC: mapper handles empty lists / nulls; FAQ text has no hard-coded numbers outside templates.

**DS-14 Search SSR sections** (app, L)

- Files: `server/controllers/property.ts` (`Promise.all`: market + `nearbycities`), `server/utils/propertyPageState.ts` (page fields), `client/src/store.ts`, `client/src/pages/Market.vue`, `client/src/pages/Property.vue` (tiles, price links, FAQ `v-collapse`, `Sitemap` nearby cities + `getZipcodesForSitemap`).
- AC: `curl /property/tx/austin` HTML contains tiles, price links, FAQ, nearby links; state / county pages unchanged; SSR state has mapped data only (size test).
- Map + list split moved to DS-18: the search page renders no map yet (needs a Map model from listing pins and a view toggle), so it is its own ticket.

**DS-15 "More" loading + search schools** (app, M)

- Files: `client/src/store.ts` (`more`, `moreState`, `loadMore(url)` like `loadPage`), `server/routes/api.ts` (`GET /property/search/:geoPath(*)/more` before `:320` and `:385`), `server/routes/api.soa.school.ts` (`getSchoolsByCityId`), `helpers/property.ts` (schools → `ListUiModel`), `Property.vue` (schools section, `.section.more`).
- AC: SSR + first client render show `.more.loading`; loads after mount; `.empty` / `.error` keep height; `Cache-Control: public, max-age=300`; route-order test.

**DS-16 Detail "more"** (app, L)

- Files: `server/routes/api.ts` (`GET /property/detail/:prId/more`), `server/routes/api.soa.poi.ts` (`getPlaces`), `helpers/property.ts` (places → tabs, meters → mi, dedupe, 5 per tab), `Property.vue` (schools, places `v-tab` + `List`, `Market.vue`, nearby sale / sold `Article` row with `.flex.scroll-x`).
- AC: one listing lookup per call; reloads on `prId` change (in-app nav); bad prId → 404; upstream down → section `.empty`, page fine.

**DS-17 P1 review + perf gate** (rev, ux, user, M)

- Do: `verify` (test, lint, build:vite, build:lib), `local-dev` smoke of `/`, `/property/tx/austin`, `/property/tx/78744`, a detail URL; Lighthouse CLS < 0.1 mobile + desktop; code-reviewer pass; ux visual pass; user sign-off. Then DS-50 (P1 docs).

**DS-20 Trends route + loader** (app, M)

- Files: `helpers/routes/propertySpaRoutes.ts`, `client/src/router.ts`, `server/routes/api.ts` (regex route like sitemap `:293`), `server/index.ts` (trends branch), `server/utils/propertyPageState.ts` (`loadPropertyTrendsPageState`), `server/controllers/index.ts` (`trends` config).
- AC: `/property/trends/tx/austin` → trends; `/property/tx/austin` still geo; tests for both in `propertySpaRoutes.test.js`.

**DS-21 Trends page** (app, M)

- Files: `client/src/pages/PropertyTrends.vue` (reuse `Market.vue`; CSS bars with `.dict` + width var; `Sitemap` nearby cities); `headerModel.ts` Trends link (comp, S follow-up).
- AC: all SSR; no CLS; zip trends work.

**DS-22 P2 review** — as DS-17 for trends; DS-50 (P2 docs).

**DS-30 Verify user / AVM APIs** (api, M) — needs user-provided test accounts and Google client id; no account creation without user OK.

- Do: verify every §14.2 / §15.3 call incl. reset field name, Google token type, `hotLeadType` / `cta`, `returnUri` allow-list, claim upsert, address → propertyId.
- Files: `docs/api/user.md` (+ event list), `docs/api/avm.md`.

**DS-31 Base component changes** (comp, M) — after user OK.

- Files: `Textbox.vue` (+ model, story: `type` password / email / tel, `inheritAttrs:false`, `$attrs` on input, `validation` forward), `directives/validation.ts` (+ `password`, `code` rules, story), `headerModel.ts` / `Header.vue` (optional `user`, sign-in action, story), `vite.lib.config.ts` if types change.
- AC: backward compatible; `build:lib` + `test:storybook` green.

**DS-32 Security base** (app, L)

- Files: `server/middleware/session.ts` (`httpOnly`, `sameSite:'lax'`, `secure` from `config.mode`; regenerate helper keeps `history` / `landingUrl`), `server/controllers/index.ts:179` (logs dev only), `server/controllers/realestate.ts` (mask path segments + user body in curl), new small middleware in `server/middleware/` for `Origin` allow-list + in-memory rate limit (one file `guard.ts`), numeric path-param guard, `no-store` helper.
- AC: tests from §16 (Origin, 429, masking, no `logs` outside dev, guard).

**DS-33 Session user + SSR gate + store** (app, M)

- Files: `server/routes/api.soa.user.ts` (fetch fns), `server/routes/api.user.ts` (`GET /me`, `POST /logout`), `server/routes/index.ts` (mount), `server/index.ts` (`user`, `favorites` into state for all pages; `private, no-store` when signed in; `/account`, `/homeowner` in gate), `client/src/store.ts` (`user`, `favorites`, `homes`, `signIn`, `post()`).
- AC: SSR header shows name without flash; `applyUi` keeps `user`; state has no email.

**DS-34 Sign-in dialog: password + sign-up** (app, L)

- Files: `client/src/pages/SignIn.vue` (one `<dialog>`, `v-form`, step classes `.step-email/.step-password/.step-signup/.step-done`, `showModal()` on store `signIn`), `api.user.ts` (`POST /login` → `/authentication`, `POST /signup` → `POST /users`, regenerate session).
- AC: generic errors (no enumeration); session regenerated; events `signin_open`, `signin_success{method:'password'}`, `signup_success`.

**DS-35 Forgot / reset** (app, M)

- Files: `api.user.ts` (`/password/forgot`, `/password/reset`), `SignIn.vue` (`.step-forgot`, `.step-reset`, `?reset=` entry, `replaceState`).
- AC: same reply for unknown email; token not in `landingUrl`; `Referrer-Policy: no-referrer` on that response.

**DS-36 Email OTP + magic link** (app, L)

- Files: `api.user.ts` (`/otp/email`, `/otp/email/verify`, `/otp/email/link` POST; nonce in session; `returnUri` from config), `SignIn.vue` (`.step-code`, `?link=` landing step that POSTs).
- AC: link from another session fails; `returnUri` tests (`//evil`, `/\evil`, `https:`); OTP verify attempts limited.

**DS-37 SMS OTP** (app, M)

- Files: `api.user.ts` (`/otp/phone`, `/otp/phone/verify` with `{email}`), `SignIn.vue` (channel choice).
- AC: send limited per email / IP; same reply for unknown email.

**DS-38 Google login** (app, M)

- Files: `.env.local` / `config.ts` (`GOOGLE_CLIENT_ID`), `SignIn.vue` (GIS script loaded on dialog open), `api.user.ts` (`/google` → `/social/secure/login/v2` → `/users/{id}/info`).
- AC: works on localhost:3000 with stage client id; `confirmToConnect` case shows "use email sign-in" message.

**DS-39 Account page + profile** (app, M)

- Files: `client/src/pages/Account.vue`, `client/src/router.ts` (`/account`), `api.user.ts` (`PUT /profile`).
- AC: logged out → `/` + dialog; profile save; phone change via `/users/{id}/phone` + verify.

**DS-40 Favorites** (app, M)

- Files: `api.user.ts` (`GET/PUT /favorites`, account list via `/favorite/properties`), `Property.vue` + `Account.vue` (Article heart `toggleStatus`), store `toggleFavorite`.
- AC: heart state SSR-correct; logged out → dialog then retry; events `favorite_add/remove`.

**DS-41 Saved search** (app, M)

- Files: `api.user.ts` (`GET/POST/DELETE /searches`), `Property.vue` toolbar button, `Account.vue` list.
- AC: signed-in only; body `{searchName, savedSearchCriteria, url, checkDuplicate}`; event `search_save`.

**DS-42 Hot lead** (app, M)

- Files: `api.user.ts` (`POST /lead`), `Property.vue` detail aside form, `data/comps/lead.js` (consent text + version).
- AC: consent required server-side; prefill when signed in; adds `landingUrl`, property fields; event `lead_submit` (no PII).

**DS-43 Claim home** (app, M)

- Files: `api.user.ts` (`POST/PUT/DELETE /homes`), `api.soa.user.ts` (`claimedHome*`), address → propertyId fetch (from DS-30), `Property.vue` claim button, `Home.vue` claim block.
- AC: 401 without session; numeric `propertyId` guard; events `home_claim`, `home_remove`.

**DS-44 Homeowner dashboard** (app, L)

- Files: `client/src/pages/Homeowner.vue`, `router.ts` + `server/index.ts` gate (`/homeowner`), `server/routes/api.soa.avm.ts` (current + history), `helpers/property.ts` (`mapHomeValue`), `config.ts` + `.env.local` (`AVM_API_DOMAIN`), `headerModel.ts` link (comp).
- AC: honors `permitAvm`; "estimate" + range; equity "not available" when loan missing / negative; CSS bars; `private, no-store`.

**DS-45 Fix `add-ga-event` skill** (docs + one developer approval, S)

- Do: `notes/decisions.md` entry → change skill to `emit('track', { component, event, data })` + raw-first design.

**DS-46 Raw tracker** (app, L)

- Files: `client/src/lib/track.ts` (subscribe `track`, batch, `sendBeacon` JSON Blob), `client/src/main.ts` (install), `server/routes/api.ts` (`POST /track`, `express.json({limit:'16kb'})`, rate limit, per-event allow-list, HMAC sid, own JSON log line), emits in pages for the §14.5 event list.
- AC: `test/track.test.js` (batch, allow-list drops PII keys, size cap); prod log line contains event data.

**DS-47 P3 security review + sign-off** (rev, user, M)

- Do: code-reviewer security pass on DS-32…DS-46 against §16; user sign-off; DS-50 (P3 docs).

**DS-50 Docs sync + close** (docs, S per phase)

- Files: `docs/README.md`, `docs/server.md`, `docs/routes-reference.md`, `docs/soa-api.md`, `docs/listing-data-pipeline.md`, `docs/change-list.md`, `server/routes/README.md`; `CLAUDE.md`, skills `local-dev`, `perf-audit` (after decisions entry); close REQ when P3 done.

#### 17.3 Ticket tracking

- On approval, tickets live as a checklist in the REQ file (`notes/requirements/REQ-20261201-demo-site.md`), one row per DS id with status. Option: also create Jira tickets (needs Atlassian MCP sign-in).
- Branch: `master` per repo rule; a multi-agent phase may use one short-lived branch, merged and deleted at phase end.

### 18. Alignment with reference implementation (reference implementation) — overrides earlier sections

Source: the reference implementation repo (`REFERENCE_REPO_PATH` in `.env.local`; files `configs/routes.js`, `vweb/common/frontendservicelib/lib/ng/*`, `www/site/homeowner/*`). Rule: copy its upstream contract, not its code style.

#### 18.1 REST vs gRPC (reference implementation today; no flag switches them)

| Feature                                                                                                                                    | reference implementation                                                                     | Our plan                         |
| ------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------- | -------------------------------- |
| Password login, sign-up, forgot / reset, email OTP + link, SMS OTP, Google, profile, favorites, saved search, hot lead                     | REST user service                                                                            | **REST** (§14 stands)            |
| AVM, market stats, listings, geoarea                                                                                                       | REST                                                                                         | **REST**                         |
| **Claim home + homeowner dashboard** (claims, value, equity, mortgages)                                                                    | **gRPC `HomeownerService` (homeowner v1 proto)**                                             | **gRPC** (§15 changed, below)    |
| Mortgage rate (monthly savings)                                                                                                            | REST rates service `GET {RATES_API_DOMAIN}/api/lending/mortgage_rates?state=&termInYears=30` | **REST** (savings back in scope) |
| Hot-lead vetting (DVS), lead eligibility, agent profile / by-zip                                                                           | gRPC                                                                                         | out of scope                     |
| `profile/v2 ConsumerAuthenticationService` (phone / profileId based) is **not** used by reference implementation → we don't use it either. |

#### 18.2 Corrections to §14 (auth etc.)

- Login: `POST /authentication` body `{name, email, password, timezone, userType, phone}`; require `activated`; on failure with `googleConnected` → tell user "use Google".
- Sign-up: `POST /users` `{email, firstName, lastName, password, phone (last 10 digits), role:'NORMAL', timezone, userByEmail, needPasswordEmail, userType}`.
- Reset: step 1 `PUT /email/reset-password {email}`; step 2 `GET /tokens/{token}/user` then `PUT /tokens/{token}/password {password}` (field **`password`**).
- Email OTP: `POST /email/otp {email, returnUri, redirectUri}`; `returnUri` = `${appHost}<link path>/{0}` (upstream fills token); verify `{email, code}`; link verify `{token}`; upstream 429 and codes 401002/401003 = too many attempts.
- SMS OTP: `POST /phone/otp {email, redirectUri}`; verify `POST /phone/otp/verify {email, code}`.
- Google: Google Identity Services **ID token**, verified server-side (`google-auth-library` `verifyIdToken`, `GOOGLE_LOGIN_CLIENT_ID`), then `POST /social/secure/login/v2 {accessToken:<idToken>, socialType:'GOOGLE', socialId:<sub>, email, role:'NORMAL', confirmToConnect:'1'}` → `GET /users/email/{email}/info`.
- Favorites: add `POST /users/{id}/favorites {propertyId, userId, type:'ADD_RED_HEART'}`; remove `PUT /users/{id}/favorites {userId, propertyId, enabled:false}`.
- Saved search: `{userId, searchName, savedSearchCriteria, url, checkDuplicate:true}`; criteria built from our filter (pageIndex 1, no sort). Sold search → name prefix "Sold: ".
- Hot lead: `POST /hotleads`; required `firstName, email, phone, hotLeadType, zipcode`; `hotLeadType` numbers: contact on detail **300**, tour request **306** (schedule) / **318** (go see this home); `cta` = button text (≤ 36 chars); `consent = { context: { purpose:['real-estate'], text, textVersion:'1.0.0' }, profiles:[…] }`.
- Session shape (like reference implementation `MUSER`): `user = { id, firstName, email }` server-side only. reference implementation has **no** rate limit / CSRF on these routes — we keep ours (§16), stricter than reference.

#### 18.3 §15 claim home / homeowner — revised

- **New dependency:** `@grpc/grpc-js` + `@grpc/proto-loader` (needed: no REST equivalent for claim value / equity / mortgages).
- **Proto:** vendor only `homeowner/v1/homeowner.proto` (+ its imports) into `server/protos/` (one folder; reference implementation uses a submodule — we copy the single file, note source commit in the file header).
- **Client:** one file `server/routes/api.grpc.homeowner.ts`: `loadSync(keepCase:false, longs:String, enums:String, defaults, oneofs)`, cached stub, TLS (`createSsl`), deadline = SOA timeout, no metadata. Functions: `listUserClaims`, `getClaim`, `addClaim`, `removeClaim`, `updateClaimMortgages`. (`updateClaimPropertyDetails`, unconfirmed mortgages → later.)
- **Data:** `Claim{ claim_id, property, mortgages[], property_value{value, low, high}, equity }` → no AVM history call needed for value/range; equity from upstream. Value history bars: AVM `GET /publicrecord/history/{publicRecordId}?months=12` (REST) — keep, optional.
- **Monthly savings:** `Σ(current P&I − refi P&I at the rates-service rate)` (reference implementation `getters.js:232-245`), rate = 30-year Conforming, purpose `RefiRateTermLimitedCO`, by state.
- **Address → propertyId:** our existing search (`nearbysearch/v2` with the address geo path, like reference implementation `api/v/search` + `includeAllAddress`) → first listing `propertyId`. No new endpoint.
- **Cut:** REST `/claimedHome`, `/claimedHome/remove`, `/{userId}/claimedHomes` (legacy in reference implementation).
- **Ownership:** `ownership_verification` exists in `Claim` → display its status; we don't verify.
- **AVM rule:** as reference implementation — detail page AVM only when `permitAvm`; claimed home always shows value unless rental.

#### 18.4 Trends — revised (§2.4, DS-13, DS-21)

- reference implementation charts use `{city|zipcode|neighborhood|county}-statistics-monthly-data-v2/metric/{trendMetric}/listingtype/{listingType}/{id}/{timePeriod}` with **lowercase** enums: `trendMetric` `medianlistprice | medianpricepersqft | inventory | mediansize | mediandom`; `listingType` `all | condo | single`; `timePeriod` `L6M | L1Y | L2Y | L3Y | L5Y`. Our earlier 404s likely came from wrong case → DS-02 re-verifies.
- Decision: if v2 works → trends page uses it (period switch possible); search / detail tiles keep `dpp-data3` (one call, 4 geos). If not → `dpp-data3` only (current plan).
- City id: `GET /citybaseurl/{baseUrl}/city` (same as §3). Nbhd id: `GET /match/citynameurl/{c}/statecode/{s}/neighborhoodnameurl/{n}/neighborhood`. Nearby cities on trends: reference implementation uses `topnearbycities`; we keep existing `nearbycities` (same purpose).

#### 18.5 Env (names only; you provide values in `.env.local`)

| Our var                                                                                               | reference implementation name         | Status                                                                |
| ----------------------------------------------------------------------------------------------------- | ------------------------------------- | --------------------------------------------------------------------- |
| `GEOAREA_API_DOMAIN`, `PROPERTY_API_DOMAIN`, `SCHOOL_API_DOMAIN`, `USER_API_DOMAIN`, `POI_API_DOMAIN` | `*_SERVICE_HOST`                      | exist (switch to stage)                                               |
| `MARKETSTATISTICS_API_DOMAIN`                                                                         | `MARKET_STATISTICS_SERVICE_HOST`      | **add**                                                               |
| `AVM_API_DOMAIN`                                                                                      | `AVM_SERVICE_HOST`                    | **add**                                                               |
| `HOMEOWNER_GRPC_HOST`                                                                                 | `HOMEOWNER_SERVICE_HOST` (gRPC, :443) | **add**                                                               |
| `RATES_API_DOMAIN`                                                                                    | rates-service host                    | **add**                                                               |
| `GOOGLE_LOGIN_CLIENT_ID`                                                                              | same                                  | **add (you provide)**                                                 |
| `SOA_API_KEY`                                                                                         | `NG_SERVICE_XM_DATA_KEY`              | exists; also send header `Soa-Api-Consumer-Source` (value to confirm) |
| `SESSION_SECRET`                                                                                      | `MEMCACHED_SECRET`                    | exists                                                                |
| Access: all internal service hosts (REST + gRPC) need the VPN from a laptop.                          |

#### 18.6 Ticket changes

- **DS-02:** + re-verify `*-monthly-data-v2` with lowercase enums; nbhd `match` endpoint.
- **DS-30:** + verify rates-service call; gRPC `listUserClaims` reachability on stage (VPN).
- **DS-38 Google:** server-side `verifyIdToken` (new dep `google-auth-library`) → upstream.
- **DS-43 Claim home** → gRPC: new `server/protos/homeowner/v1/homeowner.proto`, `server/routes/api.grpc.homeowner.ts`, deps `@grpc/grpc-js`, `@grpc/proto-loader`; decision in `notes/decisions.md` (new deps).
- **DS-44 Homeowner dashboard:** data from `Claim` (value, range, equity, mortgages) + rates-service rate → monthly savings; AVM history optional.
- **DS-13 / DS-21:** trends source per §18.4 decision.
- **New decision for you:** add gRPC deps (`@grpc/grpc-js`, `@grpc/proto-loader`) + `google-auth-library` — **yes** / no (then claim home + dashboard + Google are cut).

### 19. Form UI rule (user) — overrides §14.6 Textbox change and DS-31

- Every form input uses the **standard input style: label outside the field (above), or placeholder only** — no floating label.
- Reuse the existing global CSS, no new component:
  - Layout: `.form` → each field `<div><label for>…</label><div class="input"><input name type autocomplete placeholder data-validation></div></div>` (`client/scss/_form.scss:3-9`, `_input.scss:6-127`).
  - States: `.input.has-error` / `.input.has-success` (`_input.scss:105-114`, tooltip error text); buttons inside `.input` with `.left` / `.right`.
  - Search-style one-liners (Home hero, claim address): placeholder only, `.input` + `.btn` right.
- `Textbox` (floating label, `Textbox.vue`) is **not used** in these forms → **its §14.6 change is cut**. Plain `<input>` also fixes the review findings: `v-form` reads `input.name` (`form.ts:20`) and `v-validation` binds the input directly (`validation.ts:120`).
- Applies to: sign-in steps, sign-up, forgot / reset, OTP code, profile, hot lead, loan edit, saved-search name, claim address.
- **DS-31 shrinks to:** `v-validation` rules `password` + `code` (+ story) and Header optional `user` / sign-in (+ story). Size M → S.
- ui-ux-designer checks label / placeholder / error placement once in DS-17 (P1 has only the hero search) and DS-47 (P3 forms).

### 20. Documentation rules (user) — apply to every doc this epic writes

- **Everything is recorded in the repo** (not only this plan): DS-01 writes this whole design, section by section, into `notes/requirements/REQ-20261201-demo-site.md` (requirement + tickets), `docs/api/*.md` (one per upstream), `notes/decisions.md` (decisions), `notes/open-questions.md` (open questions). Each later ticket updates its doc in the same pass.
- **No brand names** in docs, code, comments, commits, env var names or file names: no company, product or partner names (reference site, upstream owners, lending partner). Use neutral words: "reference site", "reference implementation", "user service", "homeowner service", "rates service".
- **No hosts or local paths** in docs or code: every host, URL and local path lives in `.env.local` (never committed) and is referenced only by env var name (`GEOAREA_API_DOMAIN`, `MARKETSTATISTICS_API_DOMAIN`, `AVM_API_DOMAIN`, `HOMEOWNER_GRPC_HOST`, `RATES_API_DOMAIN`, `GOOGLE_LOGIN_CLIENT_ID`, `REFERENCE_SITE_URL`, `REFERENCE_REPO_PATH`). Docs show API paths relative to the env var: `{MARKETSTATISTICS_API_DOMAIN}/dpp-data3/...`.
- Vendored proto: keep only the service/messages we call; rename the package to a neutral name if it contains a brand (decision entry), or load it from a path in env (`HOMEOWNER_PROTO_PATH`) — **recommend: env path**, no vendored file.
- Raw stage responses used as test fixtures: strip brand words, hosts, and any personal data before they enter `test/`.
- code-reviewer checks every PR for brand words / hostnames (`rg -i` list kept outside the repo, in `.env.local` as `BRAND_DENYLIST`).

### 21. P4 — Local geo data replaces the geoarea API (project)

**Goal:** local geo data (`data/csv/*.csv` → `dist/*.json`, `getGeoData()`) is the only geo source at runtime. The geoarea API (`GEOAREA_API_DOMAIN`) is used only by an offline sync script; in the end the server has no geoarea dependency.

**Why:** fewer upstream calls per page (today one id lookup per city / zip / nbhd page), no latency or outage risk from geoarea, and one geo model (local records are already standard geo objects with `lat` / `lng`). Nearby cities already moved to local data (rule: nearby = geo info + filter, never an id).

**Runtime geoarea use today (to remove):**

| Use                                                                                              | Where                                                                                          | Replaced by                                                              |
| ------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------ |
| Geo ids for market + city schools (`citybaseurl`, `postalcodes/{zip}`, `match/.../neighborhood`) | `getGeoIds` in `server/routes/api.soa.geoarea.ts`, called by `property` config + search "more" | ids stored on local records (DS-61), read by `getGeoIds` locally (DS-62) |
| States list                                                                                      | `fetchStatesFromGeoarea` (`server/controllers/realestate.ts`)                                  | local `state` data (DS-63)                                               |
| `/soa/*` geoarea proxy routes + swagger                                                          | `api.soa.geoarea.ts` router                                                                    | removed, or served from local data where a page needs it (DS-63)         |
| Nearby cities                                                                                    | was `city/{id}/nearbycities`                                                                   | done: local data by lat / lng + radius                                   |

**Data plan:**

- Local records get the upstream ids as new fields: city `cityId`, `countyId`; zip `cityId`, `countyId`; county `countyId`; nbhd `nbhdId`, `cityId`, `countyId`. Missing → empty (runtime sends `0`, as today).
- Match rules (DS-60 verifies coverage): city by state + `cityBaseUrl` (`{city}-{st}`); zip by 5-digit code; county by state + name; nbhd by city + `nameForUrl`. Unmatched rows are listed in a sync report, never guessed.
- The sync never runs at server start or per request. It is a manual script (`npm run sync:geo`), run from a machine with access to `GEOAREA_API_DOMAIN`; output is committed data, reviewed as a diff.
- Keys and hosts only from `.env.local` (`GEOAREA_API_DOMAIN`, `SOA_API_KEY`); none in the script, the data or the report.

**Tickets (P4):**

- **DS-60 Geo sync design** (api, M): list geoarea endpoints for bulk reads per state (`/state/{st}/cities`, `/state/{st}/counties`, `/state/{st}/postalcodes`, `/city/{id}/neighborhoods`); field map local ↔ upstream; match rules; coverage sample for 2–3 states (matched %, unmatched examples). Output `docs/geo-data.md` (+ `docs/api/geoarea-ids.md` update).
- **DS-61 Sync script** (app, L): `scripts/sync-geo.mjs` + `npm run sync:geo [-- --state TX]`; per-state, throttled, resumable; writes ids into the local data source; prints a report (counts, unmatched); test with stubbed fetch. AC: rerun with no upstream change → no diff.
- **DS-62 Geo ids from local data** (app, M): `getGeoIds(geo)` reads the local record (`findLocalGeo` + nbhd lookup) — no upstream call; same return shape `{ cityId, countyId, zipcode, nbhdId, geo }`; market + city schools unchanged. AC: city / zip / nbhd pages make zero geoarea calls; tests updated.
- **DS-63 States and geo lists from local data** (app, M): states, counties, cities, zips, nbhds for any page or route that still reads geoarea come from `getGeoData()`; decide per `/soa/*` geoarea route: remove (recommended, no page uses them) or serve local.
- **DS-64 Remove runtime geoarea dependency** (app, S): delete runtime geoarea code (`fetchFromGeoarea`, `fetchStatesFromGeoarea`, router, swagger entry); `GEOAREA_API_DOMAIN` read only by the sync script; docs (`docs/soa-api.md`, `docs/api/geoarea-ids.md`, `docs/routes-reference.md`, `server/routes/README.md`). AC: `rg geoarea server/` only finds nothing or comments; app runs with `GEOAREA_API_DOMAIN` unset.
- **DS-65 P4 review + refresh routine** (rev, user, S): code-reviewer pass; agree refresh cadence and who runs the sync.

**Open questions (P4):**

- Data source for new rows: does the sync also add cities / zips / nbhds that exist upstream but not locally, or only add ids to existing rows? Recommend: ids only first; additions later.
- Neighborhood level: local nbhd data vs upstream N / R / M levels — which level do pages use? (DS-60 checks overlap.)
- Refresh cadence (monthly / on demand) and data size growth in the repo.

## Needs developer input

- [x] → user: §11 layout decisions: all 5 recommended options approved (2026-12-01). DS-04 unblocked.
- [ ] → user: §14.9 P3 decisions (steps in one dialog, raw sink, rate limits, base changes) and §18.6 new deps (`@grpc/grpc-js`, `@grpc/proto-loader`, `google-auth-library`).
- [ ] → user: values in `.env.local`: `HOMEOWNER_GRPC_HOST`, `HOMEOWNER_PROTO_PATH`, `RATES_API_DOMAIN`, `GOOGLE_LOGIN_CLIENT_ID`; stage test accounts (email inbox, SMS phone).
- [ ] → api-specialist: DS-02 / DS-30 verifications (see `notes/open-questions.md`).

## Changelog

- 2026-12-31: Recorded that property search stays behind sign-in, matching `56d5852`. Auth behavior unchanged.
- 2026-12-23: P3 tickets DS-30 to DS-47 continue in [docs/integration](../../docs/integration/README.md) (new ids in its roadmap). §14 to §16 and §18 stay here as upstream detail; where they differ on routes, files or names, the new docs win.
- 2026-12-01: DS-50 (P1, P2, P4 docs) done. Updated `docs/README.md`, `docs/server.md`, `docs/routes-reference.md`, `docs/listing-data-pipeline.md`, `docs/change-list.md`, `server/routes/README.md`; geoarea runtime route removed from all docs. Status: DS-17 signed off, DS-19.1-19.4 done, P4 done, DS-22 awaiting user review. `CLAUDE.md` and skills (`local-dev`, `create-api`, `perf-audit`) proposed in `notes/decisions.md`, not edited.
- 2026-12-01: P4 done. DS-62/63/64: pages read geo ids from local data; runtime geoarea code removed. County match fixed (99.2%). DS-65: user decided one-time sync, local geo data frozen, scope state / city / county / zip / neighborhood, no address geo.
- 2026-12-01: DS-17 signed off by the user (no blocking issue). Follow-ups recorded as DS-19.1–DS-19.4 (card row hover space, group pin list with a new `article horizontal` modifier, breadcrumb always left, `.map-marker` state CSS + standard color vars); to do later.
- 2026-12-01: Search heading (user OK). New `getGeoPlaceName(geo)` in `helpers/geo.ts` (by type: "Texas", "Travis County, TX", "Austin, TX", "Austin, TX 78744", "Southeast Austin, Austin, TX"; upstream names from `getGeoIds` when found, else title-cased slug; `titleCase` moved there from `helpers/property.ts`). `property` config sends `data.heading` ("Homes for sale in …") and uses the same place name in the search title (was the lower-case slug, "austin"). Page state + store field `heading`. `Property.vue` renders it as `h1.result-title` in a new `title` grid area in every layout (list, map, detail); while a listing is open it is a `<p>`, so the listing title stays the only H1. Checked on all 6 search page types + detail: one H1 each. Tests 150/150. Human check: on phones the heading pushes the full-height map down by one line.
- 2026-12-01: DS-01 done. `notes/decisions.md` entries: §11 layout, form UI rule, doc rule, standard geo object, API rule, P4, shared `SOA_API_KEY`, `local-dev` skill edit (proposed). Open: §14.9, new deps, env values, test accounts in `notes/open-questions.md`.
- 2026-12-01: DS-17 review run (sign-off pending). Smoke on fresh server code: `/`, city, zip, nbhd, map, detail, sitemap all 200; detail SSR has H1 + title; both `/more` routes 200. CLS (layout-shift observer in the browser, dev build; Lighthouse not installed, Docker off): desktop `/` 0.025, others ≤ 0.0002; mobile 375 px all 0.0000. Code review fixes: search cards drop `metadata` and carry `pin { lat, lng, price }` (`mapSOADataListToCards`, `helpers/article.ts`; also used for detail nearby cards) → `/property/tx/austin` HTML 216 → 104 KB, state 157 → 40 KB; `mapMarket` drops tiles / FAQ entries with missing numbers (was `$NaN`) and links price filters to the geo the numbers describe; `/more` routes cache 5 min only when a section has data, else `no-store` (`sendMore`); detail "more" skips `dpp-data3` without geo ids; `logStep` for `searchMore`, `detailMore` and route errors; Map / List toggle keeps the query. Open: search pages have no `<h1>` (never had; §2.2 said "existing"); search title uses the path slug (`austin`). Deferred (low): Home / Header autocomplete label + navigation duplicated; `LinkGroups.vue` repeats `Sitemap` markup (an optional `Sitemap` title is a base change). Note: the running dev server on :3000 predates these changes and serves old state (restart before checking). Tests 143/143.
- 2026-12-01: DS-18 done. `mapAddressToGeo` adds `lat` / `lng` from the listing address (`latitude` / `longitude`), so every search card carries its pin position. `Property.vue`: `MapView` (the `Map` component) only in `view-map`; one pin per listing (label `shortMoney(price)`, now exported from `helpers/market.ts`; popover = the listing card; `fitMarkers`). A Map / List `.btn` in the listing nav switches on the same geo: map URL = existing route `/property/<state>/<slug>/@lat,lng` (center of the pins); shown only when that route matches (state, city, zip; not nbhd / county). `client/src/pages/Property.scss` `&.view-map`: xs = map only (full height under the nav, list hidden); sm+ = sticky map left, listings right (`--result-width`). Defaults picked (user may change): toggle in the nav, xs map-only, price labels. Map URL SSR checked live (50 listings). Tests 141/141. Human check: map height, pin merge, toggle placement.
- 2026-12-01: Nearby cities moved to local geo data: `findLocalGeo` (zip page → zip record, city / nbhd page → city record) + `getNearbyCityLinks(center, cities, basePath, { max, radius })` (lat / lng within 0.5°, closest first, no self, no duplicate names) in `helpers/geo.ts`; shared `geoDistance` (also used by `helpers/ip.ts`). Search pages no longer call geoarea `nearbycities`; nearby links no longer need the id lookup. Rule recorded: one instance → fetch by its unique id; nearby → geo info + filter, never an id. Added P4 project (§21, DS-60…DS-65): local geo data replaces the geoarea API at runtime.
- 2026-12-01: DS-11 done. `client/src/pages/Home.vue` on `/`: hero (H1 + city search with the header's `/api/geo` autocomplete, SPA navigation on pick), 3 value blocks (`.grid.grid-xs-1.grid-md-3` + `.panel.outline`), "Start here" guides, then link groups "Popular cities" + "Homes by state". Copy in `data/comps/home.js`. `home` config sends `data.groups`; `toPageState` uses a config's own groups when given and now puts `kind` in `uiData.data` (client navigation updates `store.kind`). New page components: `PageFooter.vue` (the footer copied in Property and PropertySitemap, now one file) and `LinkGroups.vue` (Home groups + search nearby links). `/api/geo` searches one type (city), so the hero says "Search by city". One H1; zero upstream calls. Tests 139/139.
- 2026-12-01: Geo model audit: every address-bearing model uses the standard geo object (`{ type, state, city?, county?, zipcode?, neighborhood?, address?, id?, path? }`, `helpers/geo.ts`). `getGeoByPath` state now uppercase (was `tx`). `mapGeoIds(raw, geo)` returns `geo` (page geo + upstream names) instead of `names`. `mapMarket(raw, geo, path)` takes a geo object; detail "more" builds it with `mapAddressToGeo`. Sitemap pages put `geo` in `uiData.data` instead of `extra: { stateName, stateCode, ... }`. Dead `buildDetailBreadcrumb` removed. Coordinates: internal models already use `lat` / `lng`; `latitude` / `longitude` are read only from raw upstream fields.

- 2026-12-01: propertyId only (user rule): `mapSOADataToMetadata` sets `propertyId` from `mlsPublicRecordAssociation.id` (was the listing `id`), so card ids, `detail_<propertyId>` URLs and tracking all use it; duplicate `metadata.prId` removed; no listing-id fallback. This fixes direct detail URLs rendering no detail server-side (the listing id was sent to `/properties/{id}/primary-listing` and `/histories`, both 404). `property.get` keeps the two calls in parallel; `getDetailMore` uses `primary-listing` (its address has lat / lng and geo ids); `getListingById` (`/listings/{id}`) removed. Every search / sale / sold listing on stage carries the record id (checked: 0 missing in 50 + 50 + 50 + 7 + 6). Tests updated.
- 2026-12-01: DS-16 done. `GET /api/property/detail/:prId/more` → `getDetailMore` (`server/controllers/property.ts`): one primary-listing lookup by propertyId (its address has lat / lng and city / county / nbhd geo ids, so no geoarea lookup), then in parallel assigned schools, POI places (new `server/routes/api.soa.poi.ts`), market `dpp-data3`, nearby for sale (7) and sold (6). Mappers in `helpers/property.ts`: `mapAssignedSchools`, `mapPlaces` (tabs by `displayOrder`, closest per name, meters → mi, title case). Nearby cards drop `metadata` (57 KB → 10.6 KB) and the listing itself. Unknown listing → 404. Store `more` / `moreState` split into slots `search` and `detail` (`loadMore(url, slot)`). User OK (2026-12-01): `Detail.vue` gets an optional default slot (hidden while `placeholder`); new `Detail.stories.ts` (Default, WithSlot). `Property.vue` renders the detail sections in that slot: schools `List`, places `v-tab` + `List`, `Market`, two `.flex.scroll-x` `Article` rows; reloads on listing change. Live stage: 753 ms cold, 10.6 KB. Found (not fixed): direct load of a `detail_<listing id>` URL renders no detail server-side, because `property.get` calls `/properties/{id}/primary-listing` and `/histories` with the listing id (both 404); the client fills the detail from the search list after hydration. `Detail` placeholder has an empty `<h1>` (axe `empty-heading`), so no Placeholder story. Storybook: 2 pre-existing color-contrast failures (Layout, Textbox).
- 2026-12-01: DS-15 done. Page data `moreUrl` (`/api/property/search/{geoPath}/more`, only when the city id is known). Route `GET /api/property/search/(.+)/more` before the search catch-all, `Cache-Control: public, max-age=300`, returns `{ schools }` via `getSearchMore` (`server/controllers/property.ts`): `getCitySchools` (`api.soa.school.ts`, top 5 public by rating) → `mapCitySchools` (`helpers/property.ts`, ListUiModel; rating 0 → "Not rated"). Store: `moreUrl`, `more`, `moreState`, `loadMore(url)` (newer call wins). `Property.vue`: schools `.section.more` with skeleton, empty / error messages and retry; loads after mount and when `moreUrl` changes. `.section.more` is now a column flex with the skeleton filling the reserved height (`.schools` 28rem). Live stage: 100–350 ms, 822 B; state / unknown city → no section. Note: city-level schools are the same for every zip / nbhd in a city. Tests 132/132 (`test/search.more.test.js`, SSR markup). Human check: reserved height vs. loaded list height (CLS).
- 2026-12-01: DS-14 done. `property` config chains `getGeoIds` → `getGeoSections` (market `dpp-data3` + geoarea `nearbycities`, in parallel) beside the listing search; output `data.market` (`mapMarket`) and `data.nearby` (groups "Nearby cities" via new `getNearbyCityLinks` in `helpers/geo.ts`: drops the current city and duplicate names, max 12; "ZIP codes in {city}" via `getZipcodesForSitemap`). `mapGeoIds` now also returns `names { city, county, neighborhood }` from the lookup. Page state + store: `market`, `nearby` (`applyUi` always replaces them). `client/src/pages/Market.vue` (tiles `.grid.grid-xs-2.grid-md-4` + `.panel.outline`, price links `.flex.wrap` + `.btn.pill`, FAQ as native `<details>` instead of `v-collapse`: no JS, text stays in HTML). `Property.vue` `.geo-info` block in a new `info` grid area. Live stage: Austin 768 ms, 78744 220 ms, Southeast Austin 467 ms (cold); state / county / unknown city → no sections; added state ≈ 3.7 KB. Tests 129/129. Map split moved to new DS-18.
- 2026-12-01: DS-04 done. Mixins `scroll-x` (`mixins/_scroll.scss`) and `skeleton` (`mixins/_skeleton.scss`, reduced-motion off). `.flex.scroll-x` in `_flex.scss` (Flex story table); detail xs result row uses the mixin. `_skeleton.scss` now = shared `.skeleton` + `skeleton-shimmer` keyframes, loaded in `base.scss`; detail placeholder shimmer uses the mixin (old `detail-skeleton-shimmer` removed). `.section.more` in `client/src/pages/Property.scss`: `min-height: --section-min-height` in every state; `.loading` shows `.skeleton`; `.loaded` fades in (reduced-motion off); `.empty` / `.error` show `.more-empty` / `.more-error`. `_grid.scss`: `.grid-xl-*` from `$screen-xl-min`, `.wrap-lg` from `$screen-lg-min` (Grid story updated). Map + list split (G3) moved to DS-14: no map element on the search page yet, so the CSS could not be checked.
- 2026-12-01: §11 decided: G2 `.flex.scroll-x` in `_flex.scss`; S1 shared `.skeleton` (replaces `_skeleton.scss`); B1 + B2 grid fixes now; "more" loads after mount; trend chart = CSS bars. DS-04 unblocked.
- 2026-12-01: DS-05, DS-10, DS-12, DS-13 done. DS-13: `server/routes/api.soa.market.ts` (`getMarketData(ids)`), `helpers/market.ts` (`mapMarket`: most local geo with data, last-month tiles, `?price=_max` links, FAQ), text in `data/comps/market.js`, `test/market.test.js`. DS-12: `getGeoIds(geo)` in `api.soa.geoarea.ts` (one lookup per city / zip / nbhd page, found ids cached, misses not), `mapGeoIds` in `helpers/geo.ts`, called in `property` config (ids server-side only, used from DS-14). DS-10: `/` → home config (`server/controllers/home.ts`, zero upstream calls), `loadHomePageState`, `GET /api/home`, kind `home`; `/` reuses `PropertySitemap.vue` until DS-11 (avoids a 4th inline footer copy). DS-05: menu Home `/`, Document `/document`; Header story play fixed (it expected a non-existent "Sitemap" link). Live stage: Austin, 78744, Southeast Austin map to tiles; unknown city → null. Pending for DS-50: `.claude/skills/local-dev/SKILL.md` still says `/` is the document catalog (team config, needs decisions entry).
- 2026-12-01: DS-02 done: `docs/api/{README,marketstatistics,geoarea-ids,school,poi}.md`. Answers: `dpp-data3` takes `0` for a missing zip / nbhd (zip must be the 5-digit code, not the geoarea zip id); `*-monthly-data-v2` works with lowercase `trendMetric` / `listingType` → trends page uses v2 (one call per metric), tiles keep `dpp-data3`; do not mix the two sources in one chart; `allTypeDistressedPercent` unusable.
- 2026-12-01: DS-03 done: stage hosts in `.env.local`; `marketstatisticsApiDomain`, `poiApiDomain`, `soaTimeout` in `server/config.ts`; timeout + `parseSoaText` in both fetch helpers; `withLocation` for nearby sale / sold; `test/soa.fetch.test.js` (9 tests); `docs/soa-api.md` env table.
- 2026-12-01: created from the reviewed design; tickets DS-01…DS-50 (docs-maintainer via main session)
