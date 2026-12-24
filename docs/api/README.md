# Upstream API docs

One file per upstream used by the demo site (REQ-20261201-demo-site). Hosts live only in `server/soa/.env.local`; docs show paths relative to the env var. Auth for all except geo-boundary: header `X-MData-Key: <SOA_API_KEY>`.

| Doc                                        | Env var                       | Endpoints                                    | Page sections                                                             |
| ------------------------------------------ | ----------------------------- | -------------------------------------------- | ------------------------------------------------------------------------- |
| [geoarea-ids.md](geoarea-ids.md)           | none (retired)                | —                                            | historical; ids frozen in `data/csv`                                      |
| [marketstatistics.md](marketstatistics.md) | `MARKETSTATISTICS_API_DOMAIN` | `dpp-data3`, `*-statistics-monthly-data-v2`  | market tiles, FAQ, trends charts                                          |
| [school.md](school.md)                     | none (runtime removed)        | —                                            | local `data/schools`, `/api/school/*` packs, school search                |
| [geo-sections.md](geo-sections.md)         | -                             | `GET /api/geo-section/:section`              | lazy below-fold sections                                                  |
| [geo-boundary.md](geo-boundary.md)         | `GEO_BOUNDARY_DOMAIN`         | `{key}` (encoded polylines)                  | search map boundary                                                       |
| [home-value.md](home-value.md)             | `AVM_API_DOMAIN`              | `publicrecord/currentdata/propertyId`        | home valuation (planned)                                                  |
| [rates.md](rates.md)                       | `RATES_API_DOMAIN`            | `mortgage_rates` (not verified, no host yet) | rate estimate (planned)                                                   |
| [poi.md](poi.md)                           | none (runtime removed)        | —                                            | anchor packs only (`/api/poi/pack`, `/api/poi/anchor`); `sync:poi` script |

Full endpoint lists per service: [../soa-api.md](../soa-api.md).

Offline geo id sync (DS-60): [../geo-data.md](../geo-data.md).

## Rules found in DS-02 (2026-12-01)

- Missing zip / nbhd in `dpp-data3` → `0`.
- Market statistics zip = 5-digit postal code, never the geoarea zip `id`.
- `*-monthly-data-v2` works with lowercase `trendMetric` / `listingType`.
- School `sortable`: `page` starts at 1; enums UPPERCASE; all 5 params required.
- POI radius = integer miles; `distance` = meters; `id` not unique.
