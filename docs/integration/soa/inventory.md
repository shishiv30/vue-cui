# SOA inventory: what leaks today

| Doc      | Build | Owner                 | Depends on | Updated    |
| -------- | ----- | --------------------- | ---------- | ---------- |
| approved | n/a   | application-developer | —          | 2026-12-23 |

A static read of the repo on 2026-12-23. No upstream was called. Line numbers drift; search by name.

## Move into `server/soa/`

| What                                                  | Where today                                         | Goes to                                    |
| ----------------------------------------------------- | --------------------------------------------------- | ------------------------------------------ |
| Hosts, key, timeout                                   | `server/config.ts`                                  | `config.ts`                                |
| Fetch, key header, body repair, curl                  | `server/controllers/realestate.ts`                  | `client.ts`                                |
| Listing paths, sort enums, flags, error parsing       | `server/routes/api.soa.property.ts`                 | `listing/`                                 |
| Market path                                           | `server/routes/api.soa.market.ts`                   | `market/`                                  |
| Boundary upstream half                                | `server/routes/api.soa.boundary.ts`                 | `boundary/` (local files stay outside)     |
| Raw listing fields, photo suffix, history, type enums | `helpers/property.ts`                               | `listing/map.ts`, `listing/enums.ts`       |
| Search enums and flag names                           | `helpers/filter.ts`                                 | `listing/enums.ts`                         |
| Raw market keys                                       | `helpers/market.ts`                                 | `market/map.ts`                            |
| Raw address                                           | `mapAddressToGeo` in `helpers/geo.ts`               | `listing/map.ts`                           |
| Vendor geo ids                                        | `geoIds` in `data/index.js`, CSV columns `geo_*_id` | `ids/`                                     |
| Public routes `/api/soa/property/*`                   | `server/routes/api.soa.ts`                          | Stay public. The route calls `server/soa/` |

## Outside, but must switch to our own values

These know upstream words such as `SINGLE_FAMILY_HOUSE` or `INACTIVE`:

- `helpers/article.ts` (listing status), `server/page/filter.ts`, `server/page/mapProperty.ts`
- `server/controllers/geoSections.ts` (raw envelopes)
- `helpers/geoCanvas/extract.ts`, `helpers/geoCanvas/reply.ts`, `data/comps/geoCanvasVocab.js`
- `client/src/pages/Property.vue` (imports these helpers)

Our values already exist: the URL words `single_family`, `condo`, `sold`, `rental`. Use them everywhere.

## Functions to split (raw parsing + display text in one)

`mapSOADataToMetadata`, `mapHistoryRow`, `mapOpenHousesToComp`, `mapPropertyDetailToArticle`, `mapSOADataListToArticles`, `mapSOADataListToCards`, `getListingStatus`, `mapMarket`, `mapTrends`, `getFilterByQuery`, `getQueryByFilter`.

Raw half -> `server/soa/<domain>/map.ts`. Display half stays in `helpers/`. Done in SOA-07 and SOA-08; names and paths above are from before the move.

`mapCitySchools` and `mapAssignedSchools` read local rows dressed in the old SOA shape. Simplify them; keep them outside.

## Stay outside

`server/utils/requestLog.ts` (`logStep`, `runWithSoaLogs`: general logging), local boundary files, school packs, NCES sync, `poi-service/`.

## Problems found on the way

| #   | Problem                                                                                                      | Action                                                     |
| --- | ------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------- |
| 1   | `BaseController.get` adds `data.logs = getSoaLogs()` in every mode, so curls (key masked) reach the browser. | By design, keep (decision 15). User data masking: SOA-01   |
| 2   | `/api/soa/property/*` is public and has no caller in this repo.                                              | Keep public (decision 16). Same-domain check later: SOA-02 |
| 3   | No CI job runs `npm test`.                                                                                   | SOA-09                                                     |
