# Geo inputs per below-fold section

Verified live 2026-12-03 (stage hosts, `X-MData-Key: $SOA_API_KEY`). Sample: Austin TX cityId `56860`, countyId `56859`, zip `78744`, nbhdId `74091`, point `30.1506,-97.7291`. `$DOMAIN` = the section's `*_API_DOMAIN`.

## Route

`GET /api/geo-section/:section` (`server/routes/api.ts` → `server/controllers/geoSections.ts`).

| Item     | Value                                                                                                            |
| -------- | ---------------------------------------------------------------------------------------------------------------- |
| section  | `schools`, `places`, `market`, `forSale`, `sold`. Unknown → 404                                                  |
| Query    | `path` (local geo path, e.g. `tx/austin`) or `lat`+`lng`; homes also `exclude` (listing id to omit)              |
| Response | section model, or `null` when empty (200, `no-store`). Filled: `public, max-age=300`                             |
| Schools  | city/zip/nbhd path → native `/{cities,zipcodes,neighborhoods}/{id}/schools/sortable`; point (`lat`+`lng`) → assignedSchools; county/state path → `null` |
| Places   | lat/lng only                                                                                                     |
| Homes    | lat/lng                                                                                                          |
| Market   | city/zip/county/nbhd path only (state → null)                                                                    |

Open listing: geo = its lat/lng, market from its zipcode path. Search aside: page state `geoPath`.

## Table

| Section            | cityId  | countyId | state   | zip     | nbhd            | lat/lng                | Notes                                                                              |
| ------------------ | ------- | -------- | ------- | ------- | --------------- | ---------------------- | ---------------------------------------------------------------------------------- |
| Schools (top)      | yes     | **no**   | **no**  | yes     | yes             | **no** (assigned only) | county/state/`zips`/lat-lng listing paths all 404                                  |
| Schools (assigned) | -       | -        | -       | -       | -               | yes                    | `/property/locations/{lat},{lng}/assignedSchools` (existing)                       |
| POI places         | **no**  | **no**   | **no**  | **no**  | **no**          | yes                    | only `/latlng/{lat},{lng}/radius/{mi}/categoryids/{ids}/places`                    |
| Homes for sale     | by name | by name  | by name | by name | by name (flaky) | GET unverified (400)   | POST `/listings/nearbysearch/v2` `{input, searchType}`; no id params               |
| Homes sold         | ?       | ?        | ?       | ?       | ?               | GET unverified (400)   | POST on `/listings/nearbysoldsearch` is 405; GET returns 400 for every shape tried |
| Market             | yes     | yes      | yes     | yes     | yes             | **no**                 | path segment `{geo}` = `city`, `county`, `state`, `zipcode`, `neighborhood`        |

## Verified curls

Schools by zip (the path takes the 5-digit zip; geoarea zip id `61374` also answers, with a different zip's schools, so send the postal code):

```bash
curl -s -m 15 -H "X-MData-Key: $KEY" \
  "$SCHOOL_API_DOMAIN/zipcodes/78744/schools/sortable?page=1&size=5&type=PUBLIC&sort=RATING&order=DESC"   # 200
# /neighborhoods/74091/schools/sortable  -> 200
# /counties/56859/..., /states/TX/..., /zips/78744/... -> 404
```

POI (lat/lng only):

```bash
curl -s -m 15 -H "X-MData-Key: $KEY" "$POI_API_DOMAIN/latlng/30.1506,-97.7291/radius/1/categoryids/2,3,5,6/places"   # 200
# /cities/56860/..., /zipcodes/78744/... -> 404
```

Homes for sale by geo name (POST; `searchType` CITY / ZIPCODE / COUNTY / STATE all 200, `boundaryIndexId` echoes the geo):

```bash
curl -s -m 15 -H "X-MData-Key: $KEY" -H 'Content-Type: application/json' -X POST \
  -d '{"input":"78744","searchType":"ZIPCODE","pageIndex":1,"maxCountPerPage":2}' \
  "$PROPERTY_API_DOMAIN/listings/nearbysearch/v2"
# input: "Austin TX" CITY | "Travis County TX" COUNTY | "TX" STATE
```

Market by level (`city`, `county`, `state`, `zipcode`, `neighborhood` = 200; `zip`, `nbhd` = 404):

```bash
curl -s -m 15 -H "X-MData-Key: $KEY" \
  "$MARKETSTATISTICS_API_DOMAIN/state-statistics-monthly-data-v2/metric/medianlistprice/listingtype/all/TX/L1Y"
```

`/dpp-data3/...` stays city + zip + nbhd + county only (see `marketstatistics.md`); use the `*-statistics-monthly-data-v2` route for state.

## Risks

- `GET /listings/nearbysearch/v2` and `/listings/nearbysoldsearch` returned 400 for `lat+lng`, `location=lat,lng`, id params, and with radius/paging. The `withLocation` helper comment says `location=` works; not reproduced here. Needs the exact working call from the user.
- Nearby-by-id does not exist for homes: use name-based POST (id-based geo is not accepted).
- Neighborhood homes search with an id string returned unrelated listings; do not rely on it.
- Schools by county/state: no upstream path → `null`.
- Rule: a `path` only uses the upstream's native geo input; the geo's default lat/lng is never used. Search aside shows only sections its geo type supports (schools: city/zip/nbhd; market: city/zip/county/nbhd). The open listing uses its own lat/lng for every section without a native input (schools, places, homes); market uses its zipcode path.
- POI above point level: no upstream. Use the geo centroid lat/lng.

## Open questions

- Working request shape for GET `nearbysoldsearch`? Yes / No (ask user for a sample).
