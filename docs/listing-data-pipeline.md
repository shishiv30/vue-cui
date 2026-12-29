> Historical (`client/js/*` and EJS links below are removed). This guide describes the previous EJS property or AWS deploy flow. Current behavior is in README.md and change-list.md.

# Listing Data Pipeline (Property Reference)

Canonical guide for how **SOA Property listings** flow through Pure: raw API → **metadata** → **comp UI models** → EJS (SSR) or JSON (SPA). Use the **property page** as the reference implementation.

Normative coding rules: [`.claude/rules/project-standards.md`](../.claude/rules/project-standards.md). SOA HTTP reference: [`soa-api.md`](soa-api.md). Full `/property/tx` build → SSR → client timeline: [`property-tx-lifecycle.md`](property-tx-lifecycle.md).

## Three layers (do not mix)

| Layer                 | Module                      | Entry function                                                                                     | Output                                                       |
| --------------------- | --------------------------- | -------------------------------------------------------------------------------------------------- | ------------------------------------------------------------ |
| **1. Metadata**       | `server/soa/listing/map.ts` | `toListing(raw)`                                                                                   | Normalized `metadata` object (source of truth after mapping) |
| **2. Comp UI models** | `helpers/article.js`        | `mapPropertyToArticle(metadata)` (list), `mapPropertyDetailToArticle(listing, histories)` (detail) | Shapes for `comp_article`, `comp_article_detail`             |
| **3. Templates**      | `server/ejs/comp_*.ejs`     | Includes from `property.ejs`, `page.ejs`, etc.                                                     | HTML only; no SOA parsing                                    |

```mermaid
flowchart LR
  Raw[Raw SOA listing + histories]
  Meta[toListing]
  Card[mapPropertyToArticle]
  Detail[mapPropertyDetailToArticle]
  Comps[mapXToComp helpers]
  EJS[EJS comps]

  Raw --> Meta
  Meta --> Card
  Raw --> Detail
  Detail --> Meta
  Detail --> Card
  Detail --> Comps
  Comps --> EJS
  Card --> EJS
```

### Controller rule

After calling `mapPropertyDetailToArticle(listingRaw, historiesRaw)` (or list mappers), controllers must use **`metadata`**, **`detail.*` comp fields**, and **`buildDetailSeo(detail)`** only — not raw `listingRaw` for SEO, EJS, or business logic.

Example: [`server/controllers/property.ts`](../server/controllers/property.ts).

---

## SOA integration

### Paths

| Path         | Purpose                              | Key files                                                                                                                                    |
| ------------ | ------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------- |
| **SSR HTML** | Full property pages                  | `server/index.ts` Vue SSR → `server/controllers/property.ts`                                                                                 |
| **JSON API** | SPA detail fetch                     | `GET /api/property/detail/:prId` in `server/routes/api.ts` → same `property.get()` → `toData()`                                              |
| **HTTP API** | External/tools call named SOA routes | `/api/soa/property/<named>` → `server/routes/api.soa.property.ts` → `server/soa/listing/api.ts` → `fetchFromSoa()` in `server/soa/client.ts` |

### Property controller SOA calls

`property.get()` runs in parallel:

- `soa.listing.searchListingsByGeo(geo, filter)` — nearby listings (grid). `filter` is the page query in our words (`getFilterByQuery`, `helpers/filter.ts`).
- `soa.listing.searchListingById(prId)` and `soa.listing.searchHistoryById(prId)` — detail, in parallel. `prId` is the **propertyId** (property record id, `mlsPublicRecordAssociation.id`) from `detail_<propertyId>`; it is the only id for URLs, tracking and property API calls (no listing-id fallback)
- `searchGeoIdsByGeo(geo, getGeoData())` → `getGeoSections` — market and nearby links (DS-14). Ids come from local geo records (no upstream call); nearby cities from local lat / lng ([geo-data.md](geo-data.md)).

Called through `soa.listing` (`server/soa/listing/api.ts`) (not an internal HTTP hop to `/api/soa`).

Inside `server/soa/listing/`, `searchHousesByGeo` (`api.ts`) posts to `POST /listings/nearbysearch/v2`. `getSearchInputByGeo` (`map.ts`) picks the first matching method (5):

| Order | Required geo fields         | `input`                         |
| ----- | --------------------------- | ------------------------------- |
| 1     | zipcode + state             | `{zipcode} {state}`             |
| 2     | neighborhood + city + state | `{neighborhood} {city} {state}` |
| 3     | city + state                | `{city} {state}`                |
| 4     | county + state              | `{county} {state}`              |
| 5     | state                       | `{state}`                       |

`/property/search` has no geo path. `property.beforeGet` uses `searchCityByIpInfo`: geoip city+state when present, otherwise nearest `uscities` lat/lng from the Fuse city cache, otherwise search by IP lat/lng via `GET /listings/nearbysearch/v2`. Fuse city search is name-only; nearest-city uses the `lat`/`lng` fields on that same city list.

`searchType` is `geo.type` uppercased. App types in `helpers/geo.ts` are `state`, `city`, `county`, `zipcode`, `neighborhood`, `address`, and `school`. There is no address branch in `getSearchInputByGeo`; an address geo falls through the table above or sends an empty `input`.

A school path `/property/{state}/{city}/{id}_school` reads the school from the local files (`data/schools/`). With a boundary id it posts `POST /listings/schools/v2` (`searchType: SCHOOL`, `schoolRequest`); without one it is a box search around the school.

`toSoaFilter` (`map.ts`) turns our filter into the upstream fields; `getSearchHousePayload` puts them on the nearby-search body:

`minPrice`, `maxPrice`, `minBed`, `maxBed`, `minBath`, `maxBath`, `propertyTypes`, `minSqft`, `maxSqft`, `minLot`, `maxLot`, `minYear`, `maxYear`, `minDom`, `maxDom`, `minHoa`, `maxHoa`, `attributesTags` (`pool` and `garage` also set their own flags), `isNewListingsOnly`, `isReducedPrice`, `isVirtualTourLinkOnly`, `hasVideo`, `isNewConstruction`, `isDistressed`, `isOpenHousesOnly`, `hasPhoto`, `sortColumn` + `sortOrder` (URL `?sort=price|ppsf|sqft|year|new&order=desc|asc` → `listPrice` / `pricePerSqft` / `sqftSize` / `yearBuilt` / `onMarketDate`, `helpers/filter.ts`; enum from the property service `/v3/api-docs`. As of 2026-12-12 `nearbysearch/v2` accepts it but returns the same order: sorting is not live upstream), `searchPropertyStatus` (`FOR_RENT`, `INACTIVE` with optional `soldDateRange`, `ACTIVE`), `schoolRequest` (first school only), `pageIndex`, `maxCountPerPage`, and the viewport quartet `maxLat` / `minLat` / `maxLng` / `minLng`.

`propertyTypes` enum (verified 2026-12-12 on nearbysearch/v2, Austin TX). URL `propertyType[]` → SOA, mapped in `server/soa/listing/enums.ts`:

| URL             | SOA                   | Note                                                                       |
| --------------- | --------------------- | -------------------------------------------------------------------------- |
| `single_family` | `SINGLE_FAMILY_HOUSE` | `SINGLE_FAMILY` is not an enum: the search fails                           |
| `condo`         | `CONDO`               |                                                                            |
| `townhouse`     | `CONDO`               | no `TOWNHOUSE` enum (fails); read back as `condo`, label "Condo/Townhouse" |
| `multi_family`  | `MULTI_FAMILY`        |                                                                            |
| `mobile`        | `MOBILE`              |                                                                            |
| `land`          | `LAND`                |                                                                            |
| `other`         | `OTHER`               | valid, 0 hits in Austin                                                    |

`COMMERCIAL` is ignored (no filter); `FARM` fails.

That is 33 payload fields. Template keys that stay at their defaults and are not read from the payload include `fixerupper` and `propertyCriteriaLuxuryHome`.

### Map search by viewport

The map viewport is in the query only, never in the path: `ne=lat,lng&sw=lat,lng&zoom=N` (4 decimals; `parseMapCoords` / `mapCoordsQuery` in `helpers/url.ts`). The old `/@lat,lng` path is gone (no redirect).

| URL                                       | Search                           | SOA payload                                        |
| ----------------------------------------- | -------------------------------- | -------------------------------------------------- |
| `/property/<geoPath>?ne=..&sw=..&zoom=..` | geo boundary plus bounds         | `maxLat/maxLng/minLat/minLng`, `isHomeRoam: false` |
| `/property/search?ne=..&sw=..&zoom=..`    | no geo, no boundary, bounds only | same bounds, `isHomeRoam: true`                    |

`getFilterByQuery` reads the box, `toSoaFilter` maps it to the bounds; `getSearchHousePayload` sets `isHomeRoam` (true when there is no search input). A URL with a viewport is `noindex`: the controller returns `robots: 'noindex'`, the page state carries it, and `server/index.ts` writes `<meta name="robots">` into `<!--app-head-->`. More cases can reuse the same `robots` field.

### Auth

All SOA requests use header `X-MData-Key` from `SOA_API_KEY`. See [`soa-api.md`](soa-api.md).

---

## Layer 1: Metadata (`server/soa/listing/map.ts`)

`toListing(raw)` returns a `Listing` (`helpers/types/listing.ts`); `toHistory(raw)` returns `HistoryEntry[]`:

- Returns `null` if the listing has no property record id.
- Maps SOA Pure fields to stable names: `propertyId`, `geo`, `price`, `photos` (preview URL strings), `listingUrl`, `description` (`publicRemarks`), `groupedFeatures` (parsed object), `openHouses`, `area`, `areaUnit`, `areaDisplay`, `pricePerArea`, etc.
- The detail mapper adds `metadata.histories` from the history entries: `{ date, title, subtitle }`, newest first; `date` is an ISO timestamp, or empty (those rows last).
- Dates (`helpers/datetime.ts`): carried as timestamps, shown as `MM/DD/YYYY` (`DATE_FORMAT`) in the property's zone, whatever the server or browser time zone.
  - `metadata.timeZone` comes from the zipcode (`server/utils/searchTimeZoneByZipcode.ts`, `data/csv/uszips.csv`); unknown: UTC.
  - A value with no zone is read in `timeZone`. Exception, this source only: clock times in its listing and history dates are UTC (`server/soa/listing/map.ts` marks them); midnight and bare dates are calendar days.
  - Open houses: `startAt` / `endAt` come from the day plus the clock time, both local to the property. No `startDate`: no `startAt`, no tagged day.

Helpers that produce **comp-ready history/open-house shapes** (used by article layer):

- `mapHistoryRowsToTimelineComp(rows, timeZone)` — `comp_timeline` model
- `mapOpenHousesToComp(openHouses, timeZone)` — `comp_open_houses` model
- `normalizeGroupedFeatures()` — parses JSON string or object

**Do not** add attr/field presentation or HTML here.

---

## Layer 2: Comp UI models (`helpers/article.js`)

### List cards (`comp_article`)

```js
mapListingsToArticles(listings)
  → mapPropertyToArticle(listing)
```

Article shape: `title`, `path`, `attrs`, `fields`, `img`, `metadata` (embedded).

### Detail page (`comp_article_detail`)

```js
mapPropertyDetailToArticle(listing, history)
  → metadata = listing + histories
  → card = mapPropertyToArticle(metadata, true)  // full fields + groupedFeatures
  → comp fields via mapXToComp
```

Detail return shape (render models only):

| Field        | Comp template                | Mapper                                                                |
| ------------ | ---------------------------- | --------------------------------------------------------------------- |
| `metadata`   | (SEO, debugging, future use) | `toListing`                                                           |
| `title`      | Page `<h1>`                  | from `mapPropertyToArticle`                                           |
| `attrs`      | `comp_attrs`                 | `mapAttrsToComp(card.attrs)`                                          |
| `album`      | `comp_album`                 | `mapAlbumToComp(metadata.photos, title)`                              |
| `paragraph`  | `comp_paragraph`             | `mapParagraphToComp(metadata.description)`                            |
| `record`     | `comp_record`                | `mapRecordToComp(card.fields)`                                        |
| `openHouses` | `comp_open_houses`           | `mapOpenHousesToComp(metadata.openHouses, metadata.timeZone)`         |
| `timeline`   | `comp_timeline`              | `mapHistoryRowsToTimelineComp(metadata.histories, metadata.timeZone)` |

`buildDetailSeo(detail)` reads `detail.metadata.listingStatus` and `detail.paragraph.text` — no raw listing.

### `mapPropertyToFields(property, allFields)`

Builds fact rows (`Est`, `Bd`, `Ba`, sqft, price/sqft, year). When `allFields === true`, adds agent/office/phone and merges **groupedFeatures** via `mapGroupedFeaturesToFields()` (one field per non-empty group; empty arrays skipped).

---

## Layer 3: EJS (`server/ejs/`)

[`comp_article_detail.ejs`](../server/ejs/comp_article_detail.ejs) pattern:

```ejs
<%_ if (detail.album) { _%>
  <%- include('comp_album', { album: detail.album, getSrc }) %>
<%_ } _%>
```

Guard each include; pass `getSrc` / `getHref` from `BaseController.toPage()` model.

List cards use the shared `.article` markup: `dl.dict` for `fields` (`dt` = key/`abbr`, `dd` = value/`span`), `figure`/`figcaption` for photo credit, and status chips (`attrs`) as `.attrs`.

Listing status mapping (`getListingStatus`, `helpers/article.ts`, one source for the map pin and card attrs):

| Status                     | `theme` / `pinTheme`                                      | Text                            |
| -------------------------- | --------------------------------------------------------- | ------------------------------- |
| For sale (`ACTIVE`)        | `major`                                                   | For Sale                        |
| Pending                    | `major`                                                   | Pending / Active Under Contract |
| Sold                       | `gray`                                                    | Sold                            |
| Rental                     | `tip`                                                     | For Rent                        |
| Price up / down (for sale) | `pinTheme` + `iconTheme`: `safe active` / `danger active` | ± amount                        |

Status themes carry no `active`: in this CSS `.active` swaps foreground and background (`docs/css-design-system.md`), so only the price-change icon uses it.

---

## BaseController: `toPage` vs `toData`

|                          | `toPage`                               | `toData`                                       |
| ------------------------ | -------------------------------------- | ---------------------------------------------- |
| **Output**               | HTML (`${config.name}.ejs`)            | JSON `{ code, data, error, cost }`             |
| **SEO / breadcrumb**     | yes                                    | no                                             |
| **Theme inline CSS**     | yes                                    | no                                             |
| **`getHref` / `getSrc`** | on model                               | no                                             |
| **Static HTML cache**    | optional write                         | no                                             |
| **Typical routes**       | `property.js`, `page.js`, `default.js` | `/api/property/detail/:prId`, `/api/geo`, etc. |

Both call the same `config.get()` — property SSR and SPA share one data builder.

Contract: [`server/controllers/configBase.ts`](../server/controllers/configBase.ts).

---

## Client: plugins and property SPA

### Plugins

1. `client/js/index.js` registers plugins from `client/js/plugins/index.js`.
2. `Page` (`client/js/core/page.js`) on `dom.load` scans `[data-role]`, initializes `Plugin` lifecycle (`init` → `load` → `render`).
3. After SPA injects HTML, `emit('dom.load')` re-binds plugins (e.g. `slider` on `#detail`).

EJS must emit matching `data-role` and `data-*` options. Example: `comp_album.ejs` → `data-role="slider"` → `client/js/plugins/_slider.js`.

### Property client router

- `client/pages/property/index.js` — `Router` rules for grid / detail / map; `linkScope: 'property'`.
- `push` / `replace` / `goto` contract: [`docs/client-js-lifecycle.md` §4](client-js-lifecycle.md#4-client-router-contract).
- Detail navigation: `fetch('/api/property/detail/:prId')` → `buildPropertySpaInnerHtml(envelope.data)` in [`client/pages/property/detailSpa.js`](../client/pages/property/detailSpa.js) (renders [`comp_article_detail.ejs`](../server/ejs/comp_article_detail.ejs) + [`comp_property_nearby.ejs`](../server/ejs/comp_property_nearby.ejs) via [`client/js/core/renderEjs.js`](../client/js/core/renderEjs.js)) → `outerHTML` on `#detail` and nearby `section.result`.

**Data and markup** match SSR (`property.get()` + same EJS comps). Render context (`getHref`, `getSrc`) comes from [`helpers/ejsRenderContext.js`](../helpers/ejsRenderContext.js).

---

## Adding a new detail section

1. **SOA field** → add to `toListing` in `server/soa/listing/map.ts` and `Listing` in `helpers/types/listing.ts`.
2. **Comp model** → add `mapXToComp()` in `helpers/article.js`; call from `mapPropertyDetailToArticle`.
3. **Template** → create `server/ejs/comp_x.ejs`; include from `comp_article_detail.ejs` with `<%_ if (detail.x) { _%>`.
4. **Plugin** (if interactive) → `client/js/plugins/_x.js`, register in `plugins/index.js`, `data-role="x"` in EJS.
5. **SPA** — add include in `comp_article_detail.ejs`; property SPA picks it up automatically via client EJS bundle (no hand-built HTML).
6. **Tests** → extend `helpers/__tests__/property.test.js`.

See also [create-comp skill](../.cursor/skills/create-comp/SKILL.md) Pattern C (property detail).

---

## What belongs in `helpers/`

| In `helpers/`                                                                                | Elsewhere                           |
| -------------------------------------------------------------------------------------------- | ----------------------------------- |
| SOA/geo/listing transforms (`property`, `article`, `geo`, `path`, `url`, `fuse`, `datetime`) | Raw seed data → `data/`             |
| Pure comp-shape mappers tied to SOA (`mapHistoryRowsToTimelineComp`, `mapOpenHousesToComp`)  | DOM/runtime → `client/js/core/`     |
|                                                                                              | Controllers → `server/controllers/` |
|                                                                                              | EJS → `server/ejs/`                 |

---

## Testing

Primary mapping tests: `helpers/__tests__/property.test.js` (`toListing`, `mapPropertyDetailToArticle`, comp mappers).

Run full suite:

```bash
npm test
```

Controller contract: `server/controllers/__tests__/basecontroller.config.test.js`.

No Playwright/e2e in repo; optional Lighthouse via `npm run test:lighthouse`.

---

## Appendix: client EJS and future work

### Property detail client EJS

- Webpack [`helpers/ejs-client-loader.js`](../helpers/ejs-client-loader.js) compiles `server/ejs/*.ejs` entries with static `include('…')` partials (function sources embedded as strings, instantiated via `new Function` for browser `include` support).
- [`renderEjsTemplate`](../client/js/core/renderEjs.js) merges [`createEjsRenderContext`](../helpers/ejsRenderContext.js) (same `getHref` / `getSrc` as `BaseController.toPage`).
- Dynamic `include(variable.template)` (e.g. `page.ejs`) is not bundled yet — needs a partial registry follow-up.

### Route patterns

- Server: regexes in `helpers/routes/propertySpaRoutes.ts`, rendered by Vue SSR in `server/index.ts`.
- Client: regexes in `client/pages/property/index.js`.
- **Direction:** shared route manifest (e.g. `data/routes/property.json`) consumed by both sides.

### Optional shared route manifest (RFC sketch)

```json
{
	"detail": {
		"pattern": "^/property/<geoPath>/detail_<propertyId>",
		"params": ["state", "zip", "prId"],
		"query": { "geoPath": "{state}/{zip}", "prId": 2 }
	}
}
```

Single file imported by server route registration and client `Router` config generation (build-time or shared module).
