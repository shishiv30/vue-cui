> Historical (`client/js/*` links below are removed files). This guide describes the previous EJS property or AWS deploy flow. Current behavior is in README.md and change-list.md.

# Property `/property/tx` lifecycle

End-to-end map of **`GET /property/tx`**: webpack build vs SSR EJS, Express request → HTML, SOA/APIs (shapes and errors), and client Plugin/Router phases.

Related docs:

- Listing data layers (SOA → metadata → comps): [`listing-data-pipeline.md`](listing-data-pipeline.md)
- Client boot / Router / `dom.load` (general): [`client-js-lifecycle.md`](client-js-lifecycle.md)
- Route patterns: [`routes-reference.md`](routes-reference.md)
- Webpack: [`../build-system.md`](../build-system.md)

**This project does not use** middleware or lifecycle names like `beforeRequest`, `afterRequest`, `beforeResponse`, `afterResponse`, `beforeCompile`, or `afterBuild` as hook APIs. Sections below use **real** names only.

---

## Overview

```mermaid
flowchart TB
  subgraph build [Build time webpack]
    Entry[client/pages/property/index.js]
    Webpack[webpack emit dist/property.min.js css]
    SpaEjs[ejs-client-loader compiles SPA partials]
  end
  subgraph ssr [Request time Express]
    Route[registerProperty geo match /property/tx]
    Ctrl[BaseController property beforeGet get]
    Soa[SOA searchHouse]
    ToPage[toPage meta seo breadcrumb]
    Ejs[res.render property.ejs]
  end
  subgraph client [Browser]
    Ctx[window.context]
    Main[main Page Plugin init load render]
    Router[Router replace click]
    Spa[updateDetail API inject dom.load]
  end
  Entry --> Webpack
  SpaEjs --> Webpack
  Route --> Ctrl --> Soa --> ToPage --> Ejs
  Webpack --> Ctx
  Ejs --> Ctx --> Main --> Router --> Spa
```

---

## 1. Build / compile timeline

| Phase                             | What actually happens                                                             | Key files                                                                                                                                                                                             |
| --------------------------------- | --------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Source**                        | Property page entry, SCSS, SPA HTML builders                                      | [`client/pages/property/index.js`](../client/pages/property/index.js), [`client/src/pages/Property.scss`](../client/src/pages/Property.scss), [`detailSpa.js`](../client/pages/property/detailSpa.js) |
| **Webpack transform (“compile”)** | Babel/SCSS; **SPA** EJS partials → client `render()` via ejs-client-loader        | [`webpack.config.base.js`](../webpack.config.base.js), [`webpack.config.base.page.js`](../webpack.config.base.page.js), [`helpers/ejs-client-loader.js`](../helpers/ejs-client-loader.js)             |
| **Webpack emit (“build”)**        | `dist/property.min.js`, `property.min.css`, shell `dist/property.html`            | `npm run build:prod` / `build:stage` / `dev`                                                                                                                                                          |
| **No separate CLI**               | There is **no** `npm run compile`                                                 | —                                                                                                                                                                                                     |
| **SSR EJS**                       | **Not** baked into live `/property/tx` HTML at webpack time; rendered per request | Express views [`server/ejs/`](../server/ejs/)                                                                                                                                                         |
| **Dev HMR**                       | When `webpackHotReload` is on                                                     | [`webpack.config.dev.js`](../webpack.config.dev.js), [`server/config.ts`](../server/config.ts)                                                                                                        |

Live URL `http://localhost:3000/property/tx` is **Express SSR** (`property.ejs`), not the webpack HtmlWebpackPlugin shell `dist/property.html`.

| Informal name  | Meaning here                                                                         |
| -------------- | ------------------------------------------------------------------------------------ |
| Compile        | Webpack loaders transforming source (incl. SPA EJS → functions)                      |
| Build          | Webpack writing `dist/` assets                                                       |
| Dynamic inject | Browser SPA replacing `#detail` / nearby HTML after `GET /api/property/detail/:prId` |

---

## 2. Server request → response (`GET /property/tx`)

### Middleware and routing

Ordered path (no `beforeRequest` / `afterResponse` hooks):

1. [`server/index.ts`](../server/index.ts) — swagger → compression → session → Referrer-Policy → CORS → SOA logs → Vue SSR (`loadPropertySearchPageState`) → `app.use('/', router)`
2. Vue SSR in `server/index.ts` classifies `/property/tx` with [`helpers/routes/propertySpaRoutes.ts`](../helpers/routes/propertySpaRoutes.ts) and renders `Property.vue`. The EJS property routes are removed.

### Controller hooks that exist (property config)

Contract: [`server/controllers/configBase.ts`](../server/controllers/configBase.ts). Property implements:

| Hook        | Role on `/property/tx`                                                    |
| ----------- | ------------------------------------------------------------------------- |
| `beforeGet` | `getGeoByPath(geoPath)` → `{ geo: { state: 'tx', type: 'state' }, prId }` |
| `get`       | Parallel SOA; map articles; return page `data`                            |
| `seo`       | Prefers `model.data.seo` from `get`                                       |
| `preload`   | Welcome image preload when `welcomeImage` set                             |

**Not on property (and not inventable as Express phases):** `onError`, `beforePost`/`post`/`update`/`delete`, `beforeRequest`, `afterRequest`, `afterGet`, `afterPage`.

### `property.get()` for `/property/tx`

[`server/controllers/property.ts`](../server/controllers/property.ts):

```text
Promise.all([
  searchHouse(geo),                    // runs
  searchPropertyListingInfoById(prId),    // skipped (no prId)
  searchPropertyHistoryById(prId),        // skipped
  searchGeoIdsByGeo(geo) → getGeoSections,     // state page: no ids, no sections
])
→ detail = null
→ articles = mapListingsToArticles(nearby.listings) or []
→ return { seo, geo, articleComponent, articleTotalCount, headerComponent,
           footerComponent, welcomeImage, cdnHost, appHost, detail }
```

SOA helpers live in [`server/soa/listing/api.ts`](../server/soa/listing/api.ts). Failed SOA (`fetchFromSoa` → `null`) yields **empty articles**, still **HTTP 200** for HTML (no throw).

### `toPage` → HTML

[`BaseController.toPage`](../server/controllers/index.ts):

1. `initialMeta` — `meta.css` / `meta.js` → `/property.min.css`, `/property.min.js`; merges `preload`
2. `initialSeo` / `initialBreadcrumb` / theme `inlineCss`
3. Attach `getHref`, `getSrc`
4. `res.render('property.ejs', model)` → `res.send(html)`
5. Optional `saveStaticHtml` → `dist/property/tx.html`

### HTML

`/property/tx` is Vue SSR (`Property.vue`), not `property.ejs`. That template is removed.

### Status codes

| Case                                           | Result                                          |
| ---------------------------------------------- | ----------------------------------------------- |
| Normal (incl. empty listings)                  | **200** HTML                                    |
| `get()` throws → `code === 500`                | **500** plain text: `Unable to load this page…` |
| EJS render error                               | **500** plain text                              |
| Non-canonical geo (e.g. `/property/austin/tx`) | **301** to canonical path                       |
| `/property` alone                              | **301** → `/property/sitemap`                   |

---

## 3. APIs and data shapes

### Summary

| Endpoint                            | Used on cold `/property/tx`? | Used after article click?                | Envelope                          |
| ----------------------------------- | ---------------------------- | ---------------------------------------- | --------------------------------- |
| `GET /property/tx` (HTML)           | Yes                          | No (SPA stays on client)                 | HTML + `window.context`           |
| `GET /api/property/detail/:prId`    | No                           | Yes                                      | `{ code, data, error, cost }`     |
| `GET /api/property/:geoPath(*)`     | No                           | No (geo SPA only switches view)          | Same BaseController envelope      |
| `GET /api/property/search/:path(*)` | No                           | No                                       | Ad-hoc `{ articles, totalCount }` |
| SOA (server-only)                   | `searchHouse`                | Detail API also hits listing + histories | Internal; not browser-visible     |

### HTML / `window.context` (`model.data` for `/property/tx`)

```js
{
  seo: { title, description, desc, keywords },
  geo: { state: 'tx', type: 'state' },
  articleComponent: { name: 'article', template: 'comp_article', data: Article[] },
  articleTotalCount: number,
  headerComponent: { name, template, data },
  footerComponent: { name, template, data },
  welcomeImage: string,   // absolute CDN URL
  cdnHost, appHost: string,
  logs: { curls: string[] },
  detail: null
}
```

After `toPage`, the render model also has top-level `meta`, `seo`, `breadcrumb`, `getHref`, `getSrc`. Client hydration uses **`window.context`** (= `data` from `html_below`), not the full Express locals object.

### List card (`mapPropertyToArticle`) — abbreviated

```js
{
  metadata: /* Listing (helpers/types/listing.ts) */,
  img, imgTag, imgAlt,
  title,                    // display address
  path: '/property/{geoPath}/',
  id: '{propertyId}',
  attrs: [{ text, className }],
  fields: [{ key, value, desc, className }],
}
```

`getHref(article)` builds the `<a href>` from `appHost` + `path`.

### `GET /api/property/detail/:prId`

- **Route:** [`server/routes/api.ts`](../server/routes/api.ts) — sets `req.query.prId` → `BaseController('property').get()` → [`toData`](../server/controllers/index.ts)
- **Success (typical):** HTTP status = `code` (200)

```js
{
  code: 200,
  data: {
    /* same fields as property.get(), plus detail populated */,
    meta: { /* initialMeta: css, js, role, preload, … */ },
  },
  error: undefined,
  cost: /* ms since controller construct */,
}
```

- **Error from `get()` throw:** `{ code: 500, error: string, data: null }` via `exceptionDataHandler` (property has **no** `onError`). Note: `toData` assigns `model.data.meta`; a true `data: null` error can throw before JSON is sent.
- **Client fail rule** ([`updateDetail`](../client/pages/property/index.js)): treat as failure if `code !== 200` or truthy `error`.

With `prId`, server SOA calls **listing + histories + nearby** (geo from detail query when set by HTML detail route; API detail path sets `prId` only — see route handler).

### `GET /api/property/search/:path(*)`

Not used by the property SPA Router. Ad-hoc JSON (not `code`/`cost` envelope):

| Status | Body                                 |
| ------ | ------------------------------------ |
| 200    | `{ articles, totalCount }`           |
| 400    | `{ error: 'Invalid geo path' }`      |
| 500    | `{ error: 'Internal server error' }` |

### `GET /api/property/:geoPath(*)`

Same `property.get()` + `toData` envelope as detail. Exists for JSON consumers; **property client geo navigation does not call it** (only `switchToGrid`).

### Server-only SOA (not `/api/property/*` from the browser)

| Function                        | SOA target (approx.)                                                                                                                                                                 | On `/property/tx` SSR |
| ------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------- |
| `searchHouse(geo)`              | `POST …/listings/nearbysearch/v2` — geo `input` only; no filter. Five input methods and the 33 optional filter fields are in [`listing-data-pipeline.md`](listing-data-pipeline.md). | Yes                   |
| `searchPropertyListingInfoById` | `GET …/properties/{id}/primary-listing`                                                                                                                                              | No                    |
| `searchPropertyHistoryById`     | `GET …/properties/{id}/histories`                                                                                                                                                    | No                    |

Failures are swallowed to `null` → empty UI, still 200 HTML/JSON when `get()` does not throw.

---

## 4. Client lifecycle

### Plugin pipeline (real names)

[`Plugin.init`](../client/js/core/plugin.js) always runs:

```text
initBefore → setting.init → initAfter
→ loadBefore → setting.load → loadAfter
→ renderBefore → setting.render → renderAfter
```

Property settings define only **`init`**, **`load`**, **`render`**. Before/After wrappers still run (logging / optional hooks). These are **methods**, not bus event names.

Bus events that **do** exist: `dom.load`, `dom.updated`, `dom.resize`, `dom.scroll`.  
**Not** events: `beforeLoad`, `page.ready`, `initBefore` (as `emit` names).

### Cold boot on `/property/tx`

| Step | What runs                                                                                                                        | Where                                                                                                                                          |
| ---- | -------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| 1    | Parse SSR HTML                                                                                                                   | `property.ejs`                                                                                                                                 |
| 2    | `window.context = …`                                                                                                             | `html_below.ejs`                                                                                                                               |
| 3    | Load `/property.min.js`                                                                                                          | `meta.js`                                                                                                                                      |
| 4    | `installDOMHooks()` then `main(window, property)`                                                                                | [`client/js/index.js`](../client/js/index.js)                                                                                                  |
| 5    | Register widget plugins; `new Page` → `page.init()`                                                                              | Page extends Plugin                                                                                                                            |
| 6    | **init** — `defBool` / `defEnum`, `updateDetail`, `new Router({ linkScope: 'property' })` → click/popstate + `replace(pathname)` | [`property/index.js`](../client/pages/property/index.js), [`router.js`](../client/js/core/router.js)                                           |
| 7    | Register page instance on `body` + `loaded=2`                                                                                    | [`page.js`](../client/js/core/page.js) — prevents `dom.load` → `refreshComponents` from re-initing body/`data-role="property"` (second Router) |
| 8    | **load** — `switchToGrid()` (no `context.detail`); resolve after **1000ms**                                                      | `property.load`                                                                                                                                |
| 9    | **render** — `Page.eventListener()`; `emit('dom.load')`                                                                          | Page wrapper; property `render` is empty                                                                                                       |
| 10   | Debounced `refreshComponents` → `[data-role]` widgets                                                                            | `page.js`                                                                                                                                      |

Router rules (order): **detail** → **map** → **geo**. On `/property/tx`, `replace` matches **geo** → `loading` only calls `switchToGrid` (no fetch). Detail `loading` skips fetch only on initial `replace` (SSR detail hard load). Back/forward uses `goto` and must still `updateDetail` + `switchToDetail` because the browser already changed the URL. Contract: [`client-js-lifecycle.md` §4](client-js-lifecycle.md#4-client-router-contract).

### SPA click on article `<a>`

```text
document click → getInternalPath → shouldHandlePropertyLink
→ preventDefault → Router.push
→ routerTo(detail) → navigate → rule.loading
→ updateDetail(prId)
→ fetch GET /api/property/detail/:prId
→ buildPropertySpaInnerHtml → injectPropertySpaHtml (#detail + section.result)
→ Object.assign(window.context, …) → emit('dom.load')
→ switchToDetail (or switchToGrid on fail)
→ history.pushState
```

DOM writes go through hooks in [`dom.hook.js`](../client/js/core/dom.hook.js) → often `emit('dom.updated')` for targeted refresh, plus full `dom.load` refresh after inject.

Sitemap paths and modifier-clicks use **full navigation** (`shouldHandlePropertyLink` false).

---

## 5. Two timelines side-by-side

### Cold load `GET /property/tx`

| Time             | Layer   | Action                                                                   |
| ---------------- | ------- | ------------------------------------------------------------------------ |
| Ahead of request | Build   | `property.min.js` / `.css` already in `dist/` (or webpack-dev-server)    |
| Request          | Express | Geo route → `beforeGet` → `get` → SOA nearby → `toPage` → `property.ejs` |
| Response         | Browser | HTML + `window.context`                                                  |
| After script     | Client  | Plugin init → Router → load (grid + 1s) → render → `dom.load` widgets    |

No browser call to `/api/property/*` on first paint.

### Click listing title (detail SPA)

| Time     | Layer   | Action                                                            |
| -------- | ------- | ----------------------------------------------------------------- |
| Click    | Router  | Intercept `<a href="…/property/detail/…">`                        |
| Request  | Browser | **One** `GET /api/property/detail/:prId`                          |
| Response | JSON    | Envelope with `data.detail` + nearby, etc.                        |
| After    | Client  | Inject HTML → view-detail → `pushState` (no full document reload) |

---

## Quick “does not exist” checklist

| Name                                    | In this stack?                                  |
| --------------------------------------- | ----------------------------------------------- |
| `beforeRequest` / `afterRequest`        | No                                              |
| `beforeResponse` / `afterResponse`      | No                                              |
| `beforeCompile` / `afterBuild` as hooks | No (only webpack scripts / loaders)             |
| `afterGet` / `onError` on property      | No                                              |
| `page.ready` / `beforeLoad` bus events  | No                                              |
| Plugin `initBefore` / `loadBefore` / …  | Yes as **methods** on Plugin, not `emit` events |
| `beforeGet` / `get` / `seo` / `preload` | Yes on property route config                    |
| `dom.load` / `dom.updated`              | Yes as custom bus events                        |
