# Links and filters: build guide

| Doc      | Build | Owner                 | Depends on              | Updated    |
| -------- | ----- | --------------------- | ----------------------- | ---------- |
| approved | done  | application-developer | [standard](standard.md) | 2026-12-24 |

One step per commit. Run `npm test`, `npm run eval:geo -- --compare` and `npm run build:vite` every time.

| Task   | Do                                                                                             | Check                                                    |
| ------ | ---------------------------------------------------------------------------------------------- | -------------------------------------------------------- |
| LNK-01 | Record today's links: every filter kind, status, box, school, POI, listing tail                | Tests pass on the old code                               |
| LNK-02 | `formatFilter`, `parseFilter` and the property fields. `helpers/filter.ts` functions call them | LNK-01 unchanged; format, then parse gives the same back |
| LNK-03 | `buildLink`, `parseLink`                                                                       | Round-trip test for every row of the standard            |
| LNK-04 | Move all callers (list below)                                                                  | No hand-built search link is left; LNK-01 unchanged      |
| LNK-05 | `getReferenceLinks`. `GeoCanvas.vue` only fetches, then calls it                               | Same links for all geo canvas test cases                 |
| LNK-06 | Drill: a small second content type with mock data, in tests only                               | No change in parser, geo or link code                    |

LNK-02 goes before SOA-07: both change the filter values.

LNK-01 is built: `test/links.baseline.test.js` checks 227 links in `test/fixtures/links.json`. Change them only on purpose: `UPDATE_LINKS=1 npx tsx --test test/links.baseline.test.js`, then read the diff. Not covered, because the link is built inside a page file or needs the upstream: `Property.vue`, `GeoCanvas.vue`, `Home.vue`, `PageHeader.vue`, `router.ts`, `server/routes/api.ts`, `server/controllers/property.ts`. Check these by hand in LNK-04.

LNK-02 is built: `helpers/filterFormat.ts` reads and writes every filter kind. `PROPERTY_FIELDS` in `helpers/filter.ts` lists the property filters, in our words; `server/soa/listing/` turns them into upstream words. `inPath` holds the status words.

LNK-03 and LNK-04 are built: `helpers/searchLink.ts`, used by the server, the client router and the pages. A link under a place that names a listing is not a search: run `canonicalPropertyUrl` first.

LNK-05 is built: `getReferenceLinks` (`helpers/referenceLinks.ts`). With `miles`, one box link around the point; else the named place. An address or school also links its zip and city. `GeoCanvas.vue` fetches, then calls `getCanvasLinks` (`helpers/canvasLinks.ts`).

LNK-06 is built: `test/links.drill.test.js` adds a second content type with only its `ContentType`.

## Found while recording

| Found in LNK-01                                                            | Now                                                            |
| -------------------------------------------------------------------------- | -------------------------------------------------------------- |
| School links dropped "City" from a real name (`ok/oklahoma`)               | Fixed: `ok/oklahoma-city`; old links still open                |
| `propertyStatus[]=sold` on `/property/search` got no 301                   | Fixed. Bare `/property` keeps its query (it is the state list) |
| An old place plus an old status needed two 301s                            | Fixed: one                                                     |
| `/property/tx/austin/sold/detail_X` lost `sold`; old detail links, a query | Fixed: both kept                                               |
| `/property/austin-tx` got no 301                                           | Fixed                                                          |
| The default `order=desc` is written; a range with min above max is kept    | Kept as it is                                                  |

## Risks

| Risk                                     | Answer                                  |
| ---------------------------------------- | --------------------------------------- |
| Links already shared or indexed break    | LNK-01 first; every old form gets a 301 |
| Client and server read a URL differently | Both use `parseLink`                    |
