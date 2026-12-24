# School API

> **Runtime removed (2026-12-14):** the app no longer calls the school service and `SCHOOL_API_DOMAIN` is gone. Schools come from `data/schools/<st>.csv` (`server/utils/schoolRows.ts`): the schools section shows top-rated public schools of a city / zip / neighborhood (`searchSchoolsByArea`) or the nearest public school per level around a point; school search uses `searchSchoolById`. Ratings are frozen in the CSVs. This doc is historical.

Verified 2026-12-01 on the school **stage** host (DS-02). Sample: Austin TX cityId `56860`; point `30.1506,-97.7291`.

## 1. Summary

- **Purpose:** top-rated public schools of a city (geo search "more"); assigned schools of a point (detail page).
- **Base URL:** `{SCHOOL_API_DOMAIN}` (includes the service path prefix).
- **Used by (REQ §2):** `GET /api/geo-section/schools` (see [geo-sections.md](geo-sections.md)): city/zip/nbhd path → native schools; county/state/point or listing → assigned schools of lat/lng.

## 2. Auth and config

| Item   | Value                                                                                             |
| ------ | ------------------------------------------------------------------------------------------------- |
| Header | `X-MData-Key: <SOA_API_KEY>`                                                                      |
| Env    | `SCHOOL_API_DOMAIN`, `SOA_API_KEY`                                                                |
| Config | `config.schoolApiDomain` (exists)                                                                 |
| Fetch  | `fetchFromSoa(getSchoolApiDomain(), 'GET', path, { query })` in `server/routes/api.soa.school.ts` |

## 3. Endpoints

| Method | Path                                              | Purpose                     | Used                               |
| ------ | ------------------------------------------------- | --------------------------- | ---------------------------------- |
| GET    | `/cities/{cityId}/schools/sortable`               | city schools, sorted, paged | yes (`getCitySchools`, DS-15)      |
| GET    | `/property/locations/{lat},{lng}/assignedSchools` | assigned schools of a point | yes (`getNearbySchoolsByLocation`) |
| GET    | `/baseInfo?id=`                                   | one school                  | yes (`getSchoolBaseInfo`)          |

## 4. Contract

### 4.1 `GET /cities/{cityId}/schools/sortable` — verified

| Query   | Value                | Notes                          |
| ------- | -------------------- | ------------------------------ |
| `page`  | `1`                  | **1-based.** `0` → 400         |
| `size`  | `5`                  | 50 also works                  |
| `type`  | `PUBLIC` / `PRIVATE` | **UPPERCASE.** lowercase → 400 |
| `sort`  | `RATING`             | UPPERCASE                      |
| `order` | `DESC`               | UPPERCASE                      |

All 5 query params are required: `page` + `size` only → 400. Unknown cityId → 404.

```bash
curl -s -m 15 -H "X-MData-Key: $KEY" \
  "$DOMAIN/cities/56860/schools/sortable?page=1&size=5&type=PUBLIC&sort=RATING&order=DESC"
# $DOMAIN = value of SCHOOL_API_DOMAIN
```

Response (~0.4 s, ~7 KB for 5):

| Field                                | Type                    | Note                                             |
| ------------------------------------ | ----------------------- | ------------------------------------------------ |
| `totalCount`                         | number                  | `181` public in sample city                      |
| `schools[]`                          | array                   |                                                  |
| `.id`                                | string                  |                                                  |
| `.name`                              | string                  |                                                  |
| `.rating`                            | number 0–10             | `0` = not rated (all private schools in sample)  |
| `.level`                             | string                  | `PK, K-5`                                        |
| `.levelCode`                         | string                  | `p,e`                                            |
| `.type`                              | string                  | `public` (lowercase in response)                 |
| `.street`, `.city`, `.state`, `.zip` | string                  |                                                  |
| `.districtName`                      | string                  |                                                  |
| `.reviewCount`                       | number                  |                                                  |
| `.location`                          | `{ lat, lon, geohash }` | note `lon`, not `lng`                            |
| `.dspUrl`                            | string                  | relative path on the reference site; do not link |
| `.externalUrls[]`                    | `{ url, type }`         | third-party rating site; do not show             |
| `.distance`                          | null                    |                                                  |

```json
{
	"totalCount": 181,
	"schools": [
		{
			"id": "4805887",
			"name": "Sample Elementary School",
			"rating": 10,
			"level": "PK, K-5",
			"levelCode": "p,e",
			"type": "public",
			"street": "<street>",
			"city": "Austin",
			"state": "TX",
			"zip": "78759",
			"districtName": "<district>",
			"reviewCount": 11,
			"location": { "lat": 30.414368, "lon": -97.781013, "geohash": "9v6mnby0930h" },
			"distance": null
		}
	]
}
```

### 4.2 `GET /property/locations/{lat},{lng}/assignedSchools` — verified (existing)

```bash
curl -s -m 15 -H "X-MData-Key: $KEY" "$DOMAIN/property/locations/30.1506,-97.7291/assignedSchools"
```

| Field                              | Type                                | Note                                   |
| ---------------------------------- | ----------------------------------- | -------------------------------------- |
| `assignedSchools[]`                | array                               | 3 in sample (elementary, middle, high) |
| `.schoolName`                      | string                              | **not** `name`                         |
| `.rating`                          | number 0–10                         |                                        |
| `.level`                           | string                              | `PK, K-5`, `6-8`, `8-12`               |
| `.distance`                        | number                              | **miles** (`0.90`)                     |
| `.latitude`, `.longtitude`         | number                              | upstream typo `longtitude`             |
| `.reviewCount`                     | number                              |                                        |
| `.type`                            | string                              | `public`                               |
| `.reveiwAvgQuality`, `.reviewAvg*` | null                                | typo `reveiw`; all null                |
| `schoolDistricts[]`                | `{ id, name, ncesId, districtUrl }` | 1 in sample                            |

~0.3 s, 3.5 KB.

## 5. Behavior notes

- Two endpoints, two shapes: `name` vs `schoolName`; `location.lon` vs `longtitude`. One mapper per endpoint, same output model.
- Ties: the top 5 public schools in the sample all have rating 10. Order inside a tie is upstream order.
- Errors: 400 / 404 JSON `{ error, path, status, timestamp }` → `fetchFromSoa` returns `null` → section `.empty`.

## 6. Mapping table (`helpers/property.ts`, extend → `ListUiModel`)

| Upstream (sortable / assigned) | Our field         | Transform                      |
| ------------------------------ | ----------------- | ------------------------------ |
| `name` / `schoolName`          | item `title`      | trim                           |
| `rating`                       | item rating badge | `0` → hide badge ("Not rated") |
| `level`                        | item `subtitle`   | as is                          |
| `distance` (assigned only)     | item meta         | `toFixed(1) + ' mi'`           |
| `districtName` (sortable)      | item meta         | as is                          |
| `externalUrls`, `dspUrl`       | —                 | dropped                        |

## 7. Example code

```ts
// server/routes/api.soa.school.ts (next to getNearbySchoolsByLocation)
export function getCitySchools(cityId: number, size = 5) {
	const domain = getSchoolApiDomain();
	return fetchFromSoa(domain, 'GET', `/cities/${encodeURIComponent(cityId)}/schools/sortable`, {
		query: { page: 1, size, type: 'PUBLIC', sort: 'RATING', order: 'DESC' },
	});
}
```

```ts
// helpers/property.ts
export function mapCitySchools(raw: any) {
	const list = Array.isArray(raw?.schools) ? raw.schools : [];
	return list.map((s: any) => ({
		title: String(s.name || '').trim(),
		subtitle: s.level || '',
		rating: s.rating > 0 ? s.rating : null,
		meta: s.districtName || '',
	}));
}
```

No new route or Swagger (REQ §4); data reaches the client through the `more` routes.

## 8. Downstream impact

- `more` response `schools` → `ListUiModel`. Upstream rename of `name` / `schoolName` / `rating` breaks only the mapper.

## 9. Open questions and risks

- `.env.local` `SCHOOL_API_DOMAIN` still points to production; DS-03 switches to stage.

## Local school data (`data/schools/<st>.csv`)

`npm run sync:schools -- --state TX [--year 2023] [--with-soa] [--skip-download] [--concurrency 4]` (no `--state` = all states).

**Since REQ-20261212-open-data-sync:** the default sync uses NCES only (`nces-download` → `nces-build` → `merge:schools --refresh` → `schools:idmap`). SOA runs only with `--with-soa` (one-time rating backfill). `--skip-download` skips the NCES download. `id` = `school_id` from `data/schools-idmap/<st>.csv`. Full steps, cadence and the id rule: [open-data-sync.md](../open-data-sync.md).

- **Public schools:** NCES CCD directory via the Urban Institute Education Data API (`https://educationdata.urban.org/api/v1/schools/ccd/directory/{year}/?fips={stateFips}`). Public, no key; needs a `User-Agent` header (Cloudflare 403 otherwise). Closed schools are dropped.
- **Rating, reviews, private schools:** this SOA API (prod), `/cities/{geo_city_id}/schools/sortable` for PUBLIC, CHARTER and PRIVATE, every city of the state with a `geo_city_id` in `data/csv/uscities.csv`; then `/zipcodes/{zip}/schools/sortable` for the zips of CCD schools the cities missed (SOA splits some cities into several ids, e.g. Austin 56860 and 61347). Needs VPN.
- **Join:** CCD `ncessch` = SOA `ncesId`. CCD wins for name, location, district; SOA adds `rating`, `review_count`, `soa_id`. `--no-soa` keeps ratings from the previous CSV.
- **Columns:** `id, nces_id, soa_id, name, level (elementary|middle|high|combined|preschool|other), grades, mode (public|charter|magnet|private), type (regular|special|vocational|alternative), district_id, district_name, street, city, state, zip, county_fips, lat, lng, rating (1–10, empty = unrated), review_count, enrollment, source (ccd|soa|ccd+soa)`.
- Code: `scripts/sync-schools.mjs` (IO), `helpers/schoolSync.ts` (pure mapping and merge).

### Sync API (client local db)

Same flow as the geo cache (`docs/geo-data.md`):

| Method | Path                      | Returns                                                                                        |
| ------ | ------------------------- | ---------------------------------------------------------------------------------------------- |
| GET    | `/api/school/manifest`    | `{ format, states: { TX: "<version>" } }`, `no-cache`                                          |
| GET    | `/api/school/pack/:state` | `{ format, state, version, rows }`, rows = arrays in `SCHOOL_COLUMNS` order; 404 if not synced |

- Server: versions = md5 of each raw `data/schools/<st>.csv`; a pack is built on its first request and cached (`server/routes/api.ts`). Restart after `sync:schools`. Unknown state → 404.
- Client: `client/src/utils/schoolCache.ts` → IndexedDB `vue-cui` / `school` (key = state). `syncSchools(['TX'])` downloads only changed states; `searchSchoolsByAreaOffline({ level, mode, minRating, bounds }, state)` queries the local copy.

### School search (Geo canvas `/geo`)

- `helpers/schoolSearch.ts` (pure):
  - `parseSchoolQuery` reads the school wish from plain text: level by name ("middle school"), by a child's age ("kid 6 years old", "son is 9", "kids 8 and 12": <5 preschool, 5-10 elementary, 11-13 middle, 14-18 high) or grade ("6th grade", "kindergarten"); mode (public / charter / private, "catholic", "montessori"); rating ("rated 7+"; "top rated", "good schools", "school is very important" = 8+). No CCD state reports magnet schools, so "magnet" is not a filter.
  - `searchSchoolsByArea` recommends: schools within the geo (city or zip: same name/zip or within 5/3 km of the center, since suburbs use the big city's mailing name; county 30 km; neighborhood 3 km), school-id search first, then best rated. No school reaches the wished rating: best there is.
  - `schoolHref`: a school with an SOA id → `/property/<st>/<city>/<soaId>_school` (home search by school id). No SOA id yet → homes in the school's city.
- `/geo` reuses the canvas workflow: place chip → geo node → the top 3 schools as link nodes under the place (a click opens the school-id search), plus a "school" result group (top 8). A school name alone is searched in the typed place or state, else the user's city; only with no location is the school looked up by name: stored states first, none has it → `GET /api/school/search?name=&level=` (all states, top 5), then that state syncs.
- Cases: `test/fixtures/schoolSearchCases.js` (50 regular-user inputs) run by `test/schoolSearch.cases.test.js` against `data/schools` (skipped when not synced).
- `sync:schools` asks SOA for PUBLIC, CHARTER and PRIVATE (charter ratings arrive with the next sync).

### Home search by school id (`searchHouse`, `server/soa/listing/api.ts`)

- School with a `boundaryId` (public): `POST /listings/schools/v2` with `schoolRequest` (homes in the attendance boundary).
- No `boundaryId` (charter, private): homes within 5 mi of the school's `location` from `/baseInfo`, as a box: `POST /listings/nearbysearch/v2` `{ input: <state>, searchType: 'STATE', minLat, maxLat, minLng, maxLng, fromMapSearch: true, ...filter }`. Verified 2026-12-08: Sacred Heart Catholic School (Austin, id 4807293) → 1949 homes, all inside the box. The box reaches 5 mi to each side (~7 mi at the corners).
- `GET /listings/nearbysearch/v2` needs `location=lat,lng` **and `size`** (required; without it → 400). It has no radius param.

### School search page (`/property/<st>/<city>/<soaId>_school`)

- Heading (`searchHeading`, `helpers/filter.ts`): `<type | Homes> <for sale | sold | for rent> nearby <school name>`; a geo search: `... in <place>`. One selected property type names it ("Condo for rent in Austin, TX").
- Map button: `/property/<st>/<city>/<soaId>_school/@lat,lng`. The map shows the listings, the school pin (`data.poi` from `/baseInfo` `location`) and, for a school with one, its boundary: `data.boundaryKey` = `/baseInfo` `boundaryId` (e.g. `school-elsa-england-elementary-school-tx-p-4819534`), a valid key for `/api/geo-boundary/:key` (verified 2026-12-08).
- CSV formula guard: a text cell starting with `= + - @` (or tab/CR) is written with a leading `'` and read back without it (`readSchoolCell`); numbers stay as-is.
