# School API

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
