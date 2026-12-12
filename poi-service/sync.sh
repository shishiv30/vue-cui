#!/usr/bin/env bash
# Refresh the local US POI table from Overture Maps (free, open data).
# One DuckDB session reads the Overture parquet on S3 and writes straight to PostgreSQL.
# Needs: duckdb, psql (PostgreSQL 18 + PostGIS) and a database (default "poi").
# Usage: poi-service/sync.sh [release]   default release below.
set -euo pipefail

RELEASE="${1:-2026-11-18.0}"
DB="${POI_DB:-poi}"
S3="s3://overturemaps-us-west-2/release/${RELEASE}/theme=places/type=place/*"

# 1. Read US rows from Overture and write them to Postgres in one step.
#    Region filter keeps US-xx only; MX/CA border rows are dropped at the scan.
duckdb -no-agent -c "
INSTALL spatial; LOAD spatial; INSTALL httpfs; LOAD httpfs; SET s3_region='us-west-2';
INSTALL postgres; LOAD postgres;
ATTACH 'dbname=$DB' AS pg (TYPE postgres);
SET pg_null_byte_replacement=' ';
DROP TABLE IF EXISTS pg.poi_stage;
CREATE TABLE pg.poi_stage AS
  SELECT id, names.primary AS name, taxonomy.primary AS category,
         addresses[1].freeform AS address, addresses[1].locality AS city,
         addresses[1].region AS region, addresses[1].postcode AS zipcode,
         ST_X(geometry) AS lng, ST_Y(geometry) AS lat
    FROM read_parquet('$S3', hive_partitioning=1)
   WHERE bbox.xmin BETWEEN -125 AND -66 AND bbox.ymin BETWEEN 24 AND 50
     AND addresses[1].region LIKE 'US-%';"

# 2. Build the serving table with its geography column and GiST index, then swap in.
psql "$DB" -v ON_ERROR_STOP=1 -q <<SQL
BEGIN;
DROP TABLE IF EXISTS poi;
CREATE TABLE poi AS
  SELECT id, name, category, address, city, region, zipcode, lng, lat,
         ST_SetSRID(ST_MakePoint(lng, lat), 4326)::geography AS geom
    FROM poi_stage WHERE lng IS NOT NULL AND lat IS NOT NULL;
CREATE INDEX poi_geom_idx ON poi USING GIST (geom);
DROP TABLE poi_stage;
COMMIT;
ANALYZE poi;
SQL

psql "$DB" -At -c "SELECT '$RELEASE' || ' places=' || reltuples::bigint FROM pg_class WHERE relname = 'poi';"
