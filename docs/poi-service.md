# Local POI service

Free US places from Overture Maps (open data), served from PostgreSQL + PostGIS. Same path and response shape as the upstream POI SOA, see [api/poi.md](api/poi.md). Difference: `id` is the unique Overture id, not the category id.

Sync order and cadence with the other open sources: [open-data-sync.md](open-data-sync.md).

## 1. Setup (once)

```bash
brew install duckdb postgresql@18 postgis
brew services start postgresql@18
createdb poi
psql poi -c "CREATE EXTENSION postgis;"
```

## 2. Load or refresh data

```bash
npm run poi:sync                  # default release is set in poi-service/sync.sh
npm run poi:sync -- <release>     # e.g. 2026-11-18.0
```

One DuckDB session reads the US rows from Overture (S3) and writes them to Postgres. Then the script builds the `poi` table with its geography column and GiST index. No intermediate files.

## 3. Run the service

```bash
npm run poi:service               # http://localhost:3100
curl "http://localhost:3100/latlng/30.2672,-97.7431/radius/1/categoryids/2,3,5,6/places"
```

Env: `POI_SERVICE_PORT` (default 3100), `POI_DATABASE_URL` (default `postgres://localhost/poi`).

The app does not call it at runtime. Only `npm run sync:poi` reads its table to build `data/poi/<st>.csv`.

## 4. Categories and anchors

The category ids, names, user words and Overture types are defined once, in [data/comps/poiCategories.js](../data/comps/poiCategories.js) (read via `helpers/poiCategories.ts`). The service accepts every id there.

Anchor packs for the client (workplace search): `npm run sync:poi` writes `data/poi/<st>.csv` from the `poi` table. Restart the app to serve new packs. See [api/poi.md](api/poi.md#poi-search-our-api-req-20261212-poi-search).

## 5. Notes

- Data license: Overture Maps Places (CDLA Permissive 2.0 per Linux Foundation; one listing says ODbL). Check before redistributing.
- Source code: [poi-service/server.ts](../poi-service/server.ts), [poi-service/sync.sh](../poi-service/sync.sh).
