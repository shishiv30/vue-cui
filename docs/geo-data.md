# Geo data sync (local ↔ geoarea)

DS-60 design. Verified live 2026-12-01 on the stage geoarea (TX, CA). Goal: add upstream ids to the local CSVs offline, so pages never call geoarea at runtime (REQ §21).

## 1. Summary

- Local geo = `data/csv/*.csv`, loaded by `data/index.js` (`getGeoData()`).
- Sync = manual script (`npm run sync:geo`), never at server start or per request.
- Output = new id columns in the existing CSVs, committed, reviewed as a diff.
- Config: env `GEOAREA_API_DOMAIN` (includes service path prefix, needs VPN), `SOA_API_KEY` (header `X-MData-Key`). Script only. No host or key in repo.
- Contract notes for the three single-lookup endpoints: [api/geoarea-ids.md](api/geoarea-ids.md).

## 2. Endpoints (bulk, GET only)

| Path                       | Rows (TX / CA)    | Time       | Size (TX / CA) | Use                                     |
| -------------------------- | ----------------- | ---------- | -------------- | --------------------------------------- |
| `/state/{ST}/cities`       | 2641 / 2151       | 0.7 s      | 4.4 / 3.7 MB   | city ids + `countyId` + `cityBaseUrl`   |
| `/state/{ST}/counties`     | 254 / 58          | 0.4 s      | 164 / 39 KB    | county ids                              |
| `/state/{ST}/postalcodes`  | 4608 / n/a rows   | 0.7 s      | 5.7 MB         | zip ids, `cityId`, `countyId` (see 4.3) |
| `/city/{id}/neighborhoods` | 2.5k–11k per city | 0.55–0.8 s | 0.8–8.3 MB     | nbhd ids, grouped by type               |

- Total for the 50 states: ~3 calls per state + one per city that has local nbhds (25 cities in 18 states). About 200 calls, ~3 min throttled, ~600 MB transfer. Memory: parse one response at a time.
- Not needed: `/state/{ST}/geoInfo/*` (fewer fields, same ids), `/state/{ST}/counties/v2`, `/state/{ST}/postalcodes/v2` (display names only, 1 KB).
- All 200 OK, JSON. Cities, counties, postalcodes return an array. Neighborhoods return an object keyed by type: `{ R_NEIGHBORHOOD: [], S_NEIGHBORHOOD: [], N_NEIGHBORHOOD: [], M_NEIGHBORHOOD: [] }`.

## 3. Fields used

| Endpoint      | Field                                                        | Meaning                                               |
| ------------- | ------------------------------------------------------------ | ----------------------------------------------------- |
| cities        | `id`                                                         | cityId                                                |
| cities        | `countyId`, `countyName`                                     | countyId                                              |
| cities        | `cityBaseUrl`                                                | `{name-for-url}-{st}`, match key                      |
| cities        | `nameForUrl`, `name`, `location`                             | check only                                            |
| counties      | `id`, `name` (`Travis County`), `nameForUrl`                 | countyId, match key                                   |
| postalcodes   | `code`, `id`                                                 | zip match key; `id` is geoarea zip id, do not use     |
| postalcodes   | `cityId`, `countyId`, `cityType`                             | one row per (zip, city); `preferred` is the main city |
| neighborhoods | `id`, `cityId`, `countyId`, `nameForUrl`, `type`, `location` | nbhdId, match key                                     |

Rest (`sitemap*Url`, `listingsCount`, ...) ignored.

## 4. Match rules and coverage

Local keys come from the existing path rules (`helpers/geo.ts`). Upstream keys are already URL-safe.

### 4.1 City: `cityId`, `countyId`

- Key: `slug(city_ascii) + '-' + st` equals upstream `cityBaseUrl`. `slug` = lowercase, non-alphanumerics → `-`, trim `-`.
- Fallback key: same with a trailing ` city` stripped.
- Order matters: full name first. `Culver City` is `culver-city-ca` upstream; `getCityPath` gives `ca/culver-city`.
- Gets: `geo_city_id` = upstream `id`; `geo_county_id` = upstream `countyId`.

| State | Local | Matched | %     | Unmatched pop. share |
| ----- | ----- | ------- | ----- | -------------------- |
| TX    | 1837  | 1773    | 96.5% | 0.3%                 |
| CA    | 1591  | 1501    | 94.3% | 1.2%                 |

Unmatched are small places: TX `Steiner Ranch`, `Belterra`, `Morgan's Point Resort`, `McLendon-Chisholm`; CA `San Buenaventura` (upstream: Ventura), `Arden-Arcade`, `El Paso de Robles` (Paso Robles), `Florence-Graham`, `East Niles`. No guessing: they stay empty and go to the report.

### 4.2 County: `countyId`

- Key: state + slug of `county_full` equals upstream `name` slug.
- TX 253 / 254 (99.6%): `DeWitt County` vs upstream `De Witt County`. CA 58 / 58.
- Fix for the rest: alias list in the script (`DeWitt County` → `De Witt County`), or compare with spaces removed. Recommended: compare with spaces removed (one rule, matches both).
- Rule (`countyKey` in `helpers/geoSync.ts`): drop one trailing type word (`County`, `Parish`, `Borough`, `Census Area`, `Municipality`, `City and Borough`), read `St.` as `Saint`, compare with spaces and punctuation removed. Upstream always appends `County` (`Anchorage County` = local `Anchorage Municipality`). A trailing `City` is kept, so VA independent cities (`Alexandria City`) never collide with counties (`Charles City County`). VA city-counties are fine: upstream `Alexandria City County` matches local `Alexandria City`.
- Coverage after the rule (2026-12-01): AK 27/30, CT 0/9, DC 1/1, LA 64/64, VA 130/133.
- Left unmatched on purpose (no guessing, no distance): AK `Chugach`, `Copper River`, `Kusilvak` (upstream still has the old `Valdez Cordova`, `Wade Hampton`); CT 9 planning regions (upstream has the 8 old counties; different geography); VA `Emporia City`, `Radford City`, `Salem City` (upstream has `Radford County`, `Salem County`, no Emporia).
- `PR` (Puerto Rico): `/state/PR/cities` returns 404. Not in upstream, so no geo ids for PR rows. Expected, not a bug.
- Cities also get `countyId` from step 4.1 (more direct than name).

### 4.3 Zip: `cityId`, `countyId`

- Key: 5-digit `zip` equals upstream `code`.
- The upstream list has several rows per zip (TX 4608 rows, 2603 unique zips; 2601 have exactly one `preferred` row). Use the `preferred` row.
- TX 1989 / 1990 (99.9%, miss `75072`). CA 1802 / 1802 (100%). Upstream has ~600 to 800 more zips than local (PO box / unique codes); ignore them.
- Preferred city agrees with local `city` for 98% (TX 1950, CA 1757 of 1989 / 1802); the rest differ only by the ` City` suffix rule (`Royse City`) or spelling (`McLeod` vs `Mc Leod`).
- Gets: `geo_city_id`, `geo_county_id` from the preferred row. Alternative: take the ids from the matched local city (rule 4.1). Recommended: upstream preferred row (it is what market statistics expects for that zip).

### 4.4 Neighborhood: `nbhdId`, `cityId`, `countyId`

- Needs the city first: only for cities that appear in `usneighborhoods.csv` (25 cities, 18 states). One call per city: `/city/{geo_city_id}/neighborhoods`.
- Key: city + slug of `neighborhood_ascii` equals `nameForUrl` (flatten all four types, then index).
- Same slug rule as 4.1. The old rule (spaces → `-` only) misses `Brentwood - Highland`.

| State | Local | Matched (slug) | %     | Types matched (N / R / S / M) |
| ----- | ----- | -------------- | ----- | ----------------------------- |
| TX    | 690   | 493            | 71.4% | 220 / 222 / 47 / 4            |
| CA    | 481   | 375            | 78.0% | 303 / 21 / 45 / 6             |

- Exact old path rule alone: TX 463, CA 361. The slug rule adds 30 and 14.
- Unmatched TX 197, CA 106. Examples: `Kingswood Heights`, `Hunter's Pond Village Green`, `Countryside San Pedro`, `Otay Mesa-Nestor`, `Mid-City:City Heights`, `Old Town San Diego`, `Downtown` (Riverside).
- A location fallback (nearest upstream point within ~300 m) would catch 164 of 197 (TX) and 58 of 106 (CA), but results are mixed (`Rockwell Village` → `Rockwell Village Development` fine, `Military Facilities` → `Pomerado Terrace` wrong). Not recommended: rule "unmatched are listed, never guessed".
- Collisions: the same `nameForUrl` can exist in two types in one city (17 local rows TX + CA). Priority when more than one: `M`, `N`, `S`, `R`.

### 4.5 Neighborhood level overlap

- Upstream per city: Austin 2364 R, 94 N, 50 S, 18 M. TX (3 cities): R 10068, N 449, S 435, M 41. CA (5 cities): R 11003, N 472, S 365, M 33.
- Local `usneighborhoods` is a small curated list (3.6k rows nationwide, 690 TX), mostly well-known names. Matches land mostly in `N` (named, TX 220 / CA 303) and `R`/`S`.
- So the local list is a subset of upstream (N plus some R and S). It does not map 1:1 to the type set `M/N/R` that the property address carries (`neighborhood{M,N,R}GeoId`).
- Rule: any type may hold `nbhdId`; the type is not stored. Market and school calls take any nbhd id (`nbhdId` placeholder rule in geoarea-ids.md).

## 5. Output format

New columns appended to the existing CSVs. Existing columns, including local `id` (`uscities.csv`, `usneighborhoods.csv`) stay untouched: they are a different id space.

| CSV                   | New columns                                   |
| --------------------- | --------------------------------------------- |
| `uscities.csv`        | `geo_city_id`, `geo_county_id`                |
| `uszips.csv`          | `geo_city_id`, `geo_county_id`                |
| `uscounties.csv`      | `geo_county_id`                               |
| `usneighborhoods.csv` | `geo_nbhd_id`, `geo_city_id`, `geo_county_id` |

- Missing = empty cell. Runtime sends `0` as today.
- Stable row order, same quoting as today, so a rerun with no upstream change gives no diff.
- `data/index.js` copies the columns into the records (`cityId`, `countyId`, `nbhdId`). Regenerate the JSON cache in `data/` when CSVs change (loader already regenerates when JSON is missing).

## 6. Script `npm run sync:geo`

- Files: `scripts/sync-geo.mjs` (IO, throttle, retry), `helpers/geoSync.ts` (pure match rules, tested in `test/geoSync.test.js`).
- Run (VPN, `GEOAREA_API_DOMAIN` and `SOA_API_KEY` in `.env.local`):

```bash
npm run sync:geo -- --state TX            # one state
npm run sync:geo -- --state TX --dry-run  # match and report, write nothing
npm run sync:geo -- --state TX --force    # redo a state that already has ids
npm run sync:geo                          # all states (~3 min, ~600 MB)
```

- Steps per state: fetch cities, counties, postalcodes (sequential, ~300 ms pause) → match → for each nbhd city in that state fetch nbhds → match → write CSVs.
- Read-only GET. Timeout 60 s. One retry on 5xx. Logs show paths and statuses only, never the host or key.
- A state that already has `geo_city_id` is skipped unless `--force`. A state whose upstream call fails is left as is.
- Report: `data/geo-sync-report.json` (committed, stable order, merged per state): per level `local`, `matched`, `unmatched`, `duplicate`, plus the full unmatched lists. Nothing is guessed.
- Result is a full-file CSV diff (a new cell on every line). Rerun with no upstream change gives no further diff.
- After a CSV change, delete `dist/us*.json` so `data/index.js` regenerates the cache (it maps the columns to `cityId`, `countyId`, `nbhdId`).
- TX result (2026-12-01): city 1773/1837, county 254/254, zip 1989/1990, nbhd 493/690.

## 7. Refresh notes

- Ids are stable; new places appear slowly. Suggested cadence: twice a year or when unmatched rows matter. Decide in DS-65.
- Run from a machine on VPN. Review the CSV diff before commit.
- New local rows (CSV refresh from the source dataset) get ids on the next run; old ids are kept when the upstream call fails for a state.

## 8. Risks and quirks

- Local path rule keeps ` city` (`getCityPath`): `Culver City` is `ca/culver-city`. Fixed.
- Duplicate local city slugs in one state (`liberty`, `lakeside`, `palmer`, ...): two local rows can map to one upstream id (TX 3, CA 7). `findLocalGeo` returns the first (highest population). Sync gives both rows the same id; flag in report.
- `/state/{ST}/postalcodes` has several rows per zip. Taking the first row gives a wrong city (e.g. `75001`: `Addison` preferred, `Northeast Dallas` acceptable).
- Payloads are big (up to 8 MB per call). Never call at runtime.
- 4.4 neighborhood match is only ~71 to 78%. Pages for unmatched nbhds keep `nbhdId` empty (`0`).
- Data quality: upstream `Mc Leod`, `De Witt County` spelled differently from the local dataset.

## Geo profile (`npm run sync:profile`)

A rich profile for one geo, kept apart from the search data. Requirement: `notes/requirements/REQ-20261207-geo-profile.md`.

```bash
npm run sync:profile -- --state TX --city Austin
```

- Output: `data/geo-profile/<geo path>.json` (e.g. `tx/austin.json`). The profile keeps `id` (`ci:<simplemaps id>`) and `path`.
- Shape and rules: `helpers/geoProfile.ts`. Every field lists its sources in `sources` (one or more per field).
- Sources:
  - Census Gazetteer: land and water area, place GEOID.
  - Wikidata, looked up by GNIS id: description, aka, elevation, capital and county-seat tags.
  - `data/geo-aka.csv`: hand-kept nicknames.
  - NOAA Climate Normals 1991-2020 from the nearest station: temperature, rain, snow, extreme days, weather level 1-5 (no key).
  - IPEDS 2024 directory (Urban Institute Education Data API, no key): colleges, large universities.
  - CMS hospitals: read from a hand-downloaded `data/sources/cms-hospitals.csv` (CMS blocks scripted requests).
  - Wikidata facts: founded year, area codes, website, sister cities, top landmarks.
  - Census Geocoder: metro area (CBSA); metro population from ACS.
  - Census ACS 5-year: demographics, economy, education, housing, commute and property tax (needs `CENSUS_API_KEY` in `.env.local`; the key is never logged or cached).
- Raw responses are cached in `dist/geo-profile-raw/`. Needs network access.

## Client geo cache (offline search)

- `GET /api/geo/manifest` → `{ format, states: { TX: <version> } }` (version = hash of the state's rows).
- `GET /api/geo/pack/:state?v=<version>` (the version in the URL keeps the 1-day browser cache correct) → `{ format, state, version, rows }`. Row: `[typeIndex, name, path, lat, lng, population, parent, fips]` (fips: county only).
- Client: `client/src/utils/geoCache.ts` stores each state pack in IndexedDB via localforage (`vue-cui` / `geo`, key = state code).
  `loadGeo()` reads the stored packs into memory; `syncGeo()` downloads only states whose version changed (4 in parallel) and drops removed states.
- Search: `helpers/geoQuery.ts` (`searchGeoItems`), shared code. The `/geo` page always searches the local copy; it calls `/api/geo` only while nothing is stored yet.
- Noisy input: numbers other than a 3–5 digit zip, and words like "homes", "for sale", "near" are dropped. A 2-letter state code counts only as the last place word or after a comma, and only boosts the score.
- Bump `GEO_PACK_FORMAT` when the row shape changes; clients then ignore and re-download old packs.

## Geo profile API

- `GET /api/geo/profile/<geo path>` (e.g. `/api/geo/profile/tx/austin`, the same path as the search rows) → the profile JSON from `data/geo-profile/<geo path>.json`.
- 404 when the geo has no profile yet; 400 for a malformed path. Cached 1 day.
- Meant to be lazy-loaded by the client only when a search result needs the detail; never part of the search pack.

## Geo path rules

- Every geo path uses only `a-z`, `0-9`, `-`, `_` and `/`. `geoSlug` (`helpers/geo.ts`) builds each name segment: accents folded, `.` `'` `(` `)` dropped, anything else becomes `-` (`St. Louis` → `st-louis`).
- All path builders (`getCityPath`, `getCountyPath`, `getNeighborhoodPath`, …) use it, so pages, the search packs, profiles and sitemaps share one path.
- Old paths 301-redirect: `canonicalPropertyUrl` runs `cleanGeoPath` on `/property/<geo path>` (`/property/mo/st.-louis` → `/property/mo/st-louis`).
- Same city name twice in one state: the bigger city keeps the path; the smaller gets `-<county>` (`ca/lakeside-kern`, display name `Lakeside Kern`). Set in `data/index.js`; the property page searches by the real city name.
- A county and an independent city with the same name (6 pairs, e.g. Fairfax County / Fairfax City, VA): both are real county-equivalents with their own FIPS, never merged. The county keeps `va/fairfax_county`; the city gets `va/fairfax-city_county`. Set in `data/index.js`.

### Prefill (every type group shows 5)

- The best direct match is the **anchor**. Direct matches stay only if they match as many query words as the anchor.
- Free slots per type are filled from the anchor's relations (same state, biggest population first): state → its top counties / cities / zips / neighborhoods; county → its cities and their zips / neighborhoods; city / zip / neighborhood → its city, county, and the city's zips / neighborhoods. Then nearest places of that type (any state) until 5.
- State row: no filler. The best match's state first, then the states of the places shown in the other rows (in order), so it can hold fewer than 5.
- An exact 5-digit zip or county FIPS decides the state and beats a typed state ("78717 ca" → Texas); the typed state code is then ignored. A code that is both a zip and a FIPS uses the one in the typed state ("06085 ca" → Santa Clara County CA), else the zip ("06085" → Unionville CT). Pack rows carry the county FIPS (`GEO_PACK_FORMAT` 2).
- Prefilled items carry `suggested: true` (card class `.geo-page-item.suggested`).
- `buildGeoIndex` sorts all geos by population once; every derived list (`byType`, `byStateType`, `children`) keeps that order, so prefill never sorts. ~40 ms to build for 71,690 geos; search + prefill ≤ 15 ms.
