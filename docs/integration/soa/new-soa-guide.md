# How to connect a new SOA

| Doc      | Build | Owner          | Depends on | Updated    |
| -------- | ----- | -------------- | ---------- | ---------- |
| approved | todo  | api-specialist | SOA-10     | 2026-12-23 |

Tested by the swap drill (SOA-10): `test/soa.swap.test.js` runs search, detail, market and nearby pages on a stub for a made-up vendor (`test/stub-soa/`) and gets the recorded page models. Start a new SOA by reading the stub: it is a whole adapter on one screen.

## A. Add one service to the current SOA

1. Investigate and write `docs/api/<name>.md` (`api-investigation` skill): paths, fields, limits, errors, test inputs.
2. Add the env name to `server/soa/config.ts` and `.env.example`.
3. Write or reuse our type in `helpers/types/`. Use our words. Do not copy upstream names.
4. Write `<domain>/map.ts` with a cleaned fixture and a unit test.
5. Write `<domain>/api.ts`: function name = the job (`getRates`, not `retrieveLendingData`).
6. Map upstream errors in `errors.ts`.
7. Export it from `index.ts`.

## B. Replace the whole SOA

1. Fill this table for every job the app calls (`rg "soa\.\w+\.\w+" server scripts`):

   | Our function | New path | Input map | Output map | Error map | Gap |
   | ------------ | -------- | --------- | ---------- | --------- | --- |

2. Mark each gap: **build** (combine two calls), **hide** (the feature is off) or **ask** (business decision).
3. Build the new vendor id map in `ids/`. Our geo records only carry the old vendor ids (`cityId`, `countyId`, `nbhdId`) and our place fields: map from those.
4. Replace `config.ts`, `client.ts`, `errors.ts`, then one domain at a time.
5. Rewrite the tests that feed upstream shapes (below).
6. Prove the pages. The fixtures in `test/fixtures/soa/` replay old upstream calls, so they cannot run against a new vendor. Keep each `output`; replace the `calls` (as `test/stub-soa/vendor.js` does, or record the new vendor and compare the pages).

### What a new adapter must keep

| Job                                        | Rule                                                                                                                              |
| ------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------- |
| Every listing                              | Give `ListingFacts` to `buildListing` (`helpers/listing.ts`). Labels, area and geo are computed there                             |
| `listingStatus.name`, `listingType`        | Our values (`helpers/types/listing.ts`). Translate the vendor's enums                                                             |
| `listing.searchListingsByGeo` for a school | Call `withSchool(geo)` (`server/utils/schoolPlace.ts`): the page reads `geo.poi` and `geo.poiBoundaryKey`. No school: no listings |
| `listing.searchListingsByGeo`              | null when the call failed. No rows: `totalCount` 0                                                                                |
| `listing.fromSoaFilter`                    | Keep it: stored geo canvas feedback holds the first upstream's words                                                              |
| `value.searchValueById`                    | Ask the permission first; never fetch a number that may not be shown                                                              |
| `/api/soa/property/*` (public, raw)        | Its contract is the old upstream's. It changes with the vendor, or is removed (business decision)                                 |

### Outside `server/soa/`, expected to change

- Tests with upstream input: `test/property*.test.js`, `filter*.test.js`, `market.test.js`, `links.baseline.test.js`, `uiData.test.js`, `mapCoords.test.js`, `soa.*.test.js`, `api.value.test.js`.
- The boundary test: its `FIELDS` words and allow-list are the current upstream's.
- Offline tools: `scripts/soa-fixtures.mjs` (masks upstream fields), `scripts/soa-reverse-proxy.js`, `scripts/boundaries/`.

Anything else outside `server/soa/`: stop. Either the type leaks an upstream idea, or it is a new product feature. Write it in [decisions](../plan/decisions.md).

## Naming check

- Would a new teammate understand the word without reading the upstream docs?
- Is it the word the user interface uses?
- Is it the shortest clear word? `login`, `code`, `lead`, `value`, `rates`.
