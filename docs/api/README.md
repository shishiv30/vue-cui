# Upstream API docs

One file per upstream used by the demo site (REQ-20261201-demo-site). Hosts live only in `.env.local`; docs show paths relative to the env var. Auth for all except geo-boundary: header `X-MData-Key: <SOA_API_KEY>`.

| Doc                                        | Env var                       | Endpoints                                                                                     | Page sections                                                                  |
| ------------------------------------------ | ----------------------------- | --------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------ |
| [geoarea-ids.md](geoarea-ids.md)           | `GEOAREA_API_DOMAIN`          | `citybaseurl/{city-st}/city`, `postalcodes/{zip}`, `match/.../neighborhood`                   | id lookup for market, schools, trends                                          |
| [marketstatistics.md](marketstatistics.md) | `MARKETSTATISTICS_API_DOMAIN` | `dpp-data3`, `*-statistics-monthly-data-v2`                                                   | market tiles, FAQ, trends charts                                               |
| [school.md](school.md)                     | `SCHOOL_API_DOMAIN`           | `cities/{id}/schools/sortable`, `assignedSchools`; local data, `/api/school/*`, school search | geo search + detail schools                                                    |
| [geo-sections.md](geo-sections.md)         | -                             | `GET /api/geo-section/:section`                                                               | lazy below-fold sections                                                       |
| [geo-boundary.md](geo-boundary.md)         | `GEO_BOUNDARY_DOMAIN`         | `{key}` (encoded polylines)                                                                   | search map boundary                                                            |
| [poi.md](poi.md)                           | `POI_API_DOMAIN`              | `latlng/.../places`                                                                           | detail nearby places; `/geo` POI search (`/api/poi/*`, see poi.md §POI search) |

Full endpoint lists per service: [../soa-api.md](../soa-api.md).

Offline geo id sync (DS-60): [../geo-data.md](../geo-data.md).

## Rules found in DS-02 (2026-12-01)

- Missing zip / nbhd in `dpp-data3` → `0`.
- Market statistics zip = 5-digit postal code, never the geoarea zip `id`.
- `*-monthly-data-v2` works with lowercase `trendMetric` / `listingType`.
- School `sortable`: `page` starts at 1; enums UPPERCASE; all 5 params required.
- POI radius = integer miles; `distance` = meters; `id` not unique.
