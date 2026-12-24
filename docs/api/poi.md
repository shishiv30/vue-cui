# POI (places) API

> **Runtime removed (2026-12-14):** the app no longer calls the POI service. No `/api/poi/nearby`, `/api/poi/city`, places geo section or `POI_API_DOMAIN`. Only `npm run sync:poi` reads the poi-service Postgres table to build `data/poi/<st>.csv`. The rest of this doc is the historical contract.

Verified 2026-12-01 on the poi **stage** host (DS-02). Sample point `30.1506,-97.7291` (suburban) and `30.2672,-97.7431` (downtown).

## 1. Summary

- **Purpose:** nearby places by category (restaurants, groceries, parks, cafes) for the detail page "Nearby places" tabs.
- **Base URL:** `{POI_API_DOMAIN}` (includes the service path prefix).
- **Used by (REQ §2.3, §3):** `GET /api/geo-section/places?lat&lng` (see [geo-sections.md](geo-sections.md)) → `{ places }` (`{ title, list }[]`, 5 per tab).

## 2. Auth and config

| Item   | Value                                            |
| ------ | ------------------------------------------------ |
| Header | `X-MData-Key: <SOA_API_KEY>`                     |
| Env    | `POI_API_DOMAIN`, `SOA_API_KEY`                  |
| Config | `config.poiApiDomain`                            |
| Fetch  | `fetchFromSoa(config.poiApiDomain, 'GET', path)` |

## 3. Endpoints

| Method | Path                                                          | Purpose                         | Used                           |
| ------ | ------------------------------------------------------------- | ------------------------------- | ------------------------------ |
| GET    | `/latlng/{lat},{lng}/radius/{miles}/categoryids/{ids}/places` | places by category near a point | yes (`getNearbyPlaces`, DS-16) |

## 4. Contract — verified

| Param         | Value              | Notes                                |
| ------------- | ------------------ | ------------------------------------ |
| `lat,lng`     | `30.1506,-97.7291` | one segment; bad value → 404         |
| `radius`      | `1`                | **miles, integer only.** `0.5` → 400 |
| `categoryids` | `2,3,5,6`          | comma list                           |

| Category id | `categoryName` | `displayOrder` |
| ----------- | -------------- | -------------- |
| 2           | Restaurants    | 30             |
| 3           | Grocery Stores | 2              |
| 5           | Parks          | 5              |
| 6           | Cafes          | 20             |

```bash
curl -s -m 15 -H "X-MData-Key: $KEY" "$DOMAIN/latlng/30.1506,-97.7291/radius/1/categoryids/2,3,5,6/places"
# $DOMAIN = value of POI_API_DOMAIN
```

| Field                                                      | Type                                         | Note                                       |
| ---------------------------------------------------------- | -------------------------------------------- | ------------------------------------------ |
| `availableCategories[]`                                    | `{ categoryId, categoryName, displayOrder }` | only categories with results               |
| `places[]`                                                 | array                                        | sorted by `distance` ascending             |
| `.name`                                                    | string                                       | ALL CAPS                                   |
| `.categoryId` / `.categoryName`                            | number / string                              |                                            |
| `.distance`                                                | number                                       | **meters**                                 |
| `.address`, `.city`, `.state`, `.zipcode`                  | string                                       | ALL CAPS; zip may be ZIP+4                 |
| `.latitude`, `.longitude`                                  | number                                       | also `location { lat, lon }`               |
| `.poiTypeName`                                             | string                                       | sub-type, e.g. `MISCELLANEOUS FOOD STORES` |
| `.id`                                                      | number                                       | **not unique**: equals the category id     |
| `.rating`                                                  | null                                         | always null                                |
| `.cityId`, `.countyId`, `.neighborhood`, `*NeighborhoodId` | null                                         | always null                                |

```json
{
	"availableCategories": [
		{ "categoryId": 3, "categoryName": "Grocery Stores", "displayOrder": 2 },
		{ "categoryId": 5, "categoryName": "Parks", "displayOrder": 5 },
		{ "categoryId": 2, "categoryName": "Restaurants", "displayOrder": 30 }
	],
	"places": [
		{
			"id": 3,
			"name": "SAMPLE MARKET",
			"categoryId": 3,
			"categoryName": "Grocery Stores",
			"poiTypeName": "MISCELLANEOUS FOOD STORES",
			"distance": 858.0,
			"address": "<street>",
			"city": "AUSTIN",
			"state": "TX",
			"zipcode": "78747-3906",
			"latitude": 30.1511,
			"longitude": -97.738,
			"rating": null
		}
	]
}
```

Size and latency:

| Point / radius  | Places | Size                                     | Latency   |
| --------------- | ------ | ---------------------------------------- | --------- |
| suburban, 1 mi  | 8      | 4.5 KB                                   | 0.4 s     |
| suburban, 5 mi  | 162    | 88 KB                                    | 0.5 s     |
| downtown, 1 mi  | 206    | 110 KB                                   | 0.4–0.5 s |
| downtown, 10 mi | 240    | 128 KB                                   | 0.4 s     |
| ocean `0,-140`  | 0      | `{"availableCategories":[],"places":[]}` | 0.4 s     |

One 7 s outlier seen (single category). `SOA_TIMEOUT` covers it.

## 5. Behavior notes

- **Cap: 60 places per category.** Downtown hits the cap at 1 mi.
- `id` is the category id → dedupe key must be `name + address`. Same name at different addresses (chains) is normal; keep the closest one per name in a tab.
- `distance` is meters; radius is miles.
- Names / addresses are ALL CAPS → title-case in the mapper.
- Empty area → 200 with empty arrays (not 404) → tab hidden, section `.empty` if all empty.
- Never put the raw body in SSR state (up to 128 KB).

## 6. Mapping table (`helpers/property.ts`, extend → `{ title, list: ListUiModel }[]`)

| Upstream          | Our field       | Transform                                      |
| ----------------- | --------------- | ---------------------------------------------- |
| `categoryName`    | tab `title`     | group by `categoryId`; order by `displayOrder` |
| `name`            | item `title`    | title-case                                     |
| `distance`        | item meta       | `(m / 1609.344).toFixed(1) + ' mi'`            |
| `address`, `city` | item `subtitle` | title-case                                     |
| `name + address`  | dedupe key      | drop repeats; then keep first per `name`       |
| —                 | list length     | first 5 per tab                                |

## 7. Example code

```ts
// server/routes/api.soa.poi.ts (new, fetch only, REQ §4)
import config from '../config.js';
import { fetchFromSoa } from '../soa/client.js';

export const POI_CATEGORY_IDS = '2,3,5,6';

export function getNearbyPlaces(lat: number, lng: number, radiusMiles = 1) {
	const path = `/latlng/${lat},${lng}/radius/${Math.max(1, Math.round(radiusMiles))}/categoryids/${POI_CATEGORY_IDS}/places`;
	return fetchFromSoa(config.poiApiDomain, 'GET', path);
}
```

```ts
// helpers/property.ts
const METERS_PER_MILE = 1609.344;
const titleCase = (s = '') => s.toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase());

export function mapPlaces(raw: any, perTab = 5) {
	const places = Array.isArray(raw?.places) ? raw.places : [];
	const cats = Array.isArray(raw?.availableCategories) ? [...raw.availableCategories] : [];
	cats.sort((a, b) => a.displayOrder - b.displayOrder);
	return cats
		.map((cat: any) => {
			const seen = new Set<string>();
			const list = places
				.filter((p: any) => p.categoryId === cat.categoryId)
				.filter((p: any) => !seen.has(p.name) && seen.add(p.name))
				.slice(0, perTab)
				.map((p: any) => ({
					title: titleCase(p.name),
					subtitle: titleCase([p.address, p.city].filter(Boolean).join(', ')),
					meta: `${(p.distance / METERS_PER_MILE).toFixed(1)} mi`,
				}));
			return { title: cat.categoryName, list };
		})
		.filter((tab) => tab.list.length);
}
```

(`places` is sorted by distance, so "first per name" = closest.)

## 8. Downstream impact

- Only the detail `more` response `places` uses this. Category name change upstream changes tab titles only.

## 9. Open questions and risks

- `.env.local` `POI_API_DOMAIN` still points to production; DS-03 switches to stage.
- Data quality: names include company legal names (`... LLC`); `rating` always null → no rating UI.

## POI search (our API, REQ-20261212-poi-search)

Workplace and category search on the geo canvas (`/geo`). Same flow as school search, no boundary.

| Method | Path                                   | Returns                                                                                                                                                                                                                                       |
| ------ | -------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| GET    | `/api/poi/manifest`                    | `{ format, states: { TX: "<version>" } }`, `no-cache`                                                                                                                                                                                         |
| GET    | `/api/poi/pack/:state`                 | `{ format, state, version, rows }` anchor rows in `POI_PACK_COLUMNS` order (`id,name,category,lat,lng,city,zip,aka`; `aka` from `data/poi-enrich`, format 2; the CSV's `address` column stays server-side). 404 when the state is not synced. |
| GET    | `/api/poi/search?name=apple[&lat&lng]` | `{ rows }` top 5 anchors across all states; with the user's `lat`/`lng` the employer site nearest the user comes first (`POI_COLUMNS` + `state`), for a query that names no place. 400 when name < 2 chars.                                   |

- Categories (~25: key, upstream id, words, Overture types, default radius): `data/comps/poiCategories.js`, read via `helpers/poiCategories.ts`. Ids 2/3/5/6 match upstream; ids ≥ 101 exist on the local poi-service only.
- Anchors: named employers, campuses, hospitals, airports, malls (`POI_ANCHOR_TYPES`). `npm run sync:poi [-- --state TX]` writes `data/poi/<st>.csv` from the local poi-service table (~284k rows, 52 states).
- Category POIs (cafes, gyms, parks): no local source, so category queries return no POIs.
- Client: `client/src/utils/poiCache.ts` → IndexedDB `vue-cui` / `poi` (shared code with schools: `statePackCache.ts`). Server packs: `csvPacks` in `server/routes/api.ts`.
- Search page `?poi[]=<id>` (a pack row id, e.g. `curated:nvidia:3`): `server/utils/poiRows.ts` `searchPoiById` → `geo.poi` (type `poi`) → map pin (`icon-map-marker`, name only) and heading "Homes for sale nearby <name>". Same path as a school search, minus the boundary: the geo search and its boundary stay. The geo canvas adds it to its links for a named anchor ("I work at NVIDIA").
- Parse: `parsePoiQuery(text, places)` in `helpers/poiSearch.ts` → `{ kind: 'anchor' | 'category', name?, categoryIds, radiusMiles }`. Radius: "within N miles" > walking (1) > workplace (3) > category default. Cases: `test/fixtures/poiSearchCases.js`.
- Employer phrases: "I work at/in/for X", "my wife works for X", "my office is at X" → workplace anchor. A named workplace beats "near me" / "closer to my work".
- Anchor ranking (`searchPoisByName`): exact name > brand itself ("Apple - Tantau 14", "Apple Inc", "Apple Park") > starts with > contains. No place typed: popular employers' HQ city / state first (`POI_EMPLOYERS`), then the biggest same-name cluster (~15 km).
- Nicknames: `POI_ANCHOR_ALIASES` ("msft", "mit", "lax"); used only when no row has that exact name.
- Sync extras: rows outside `POI_ANCHOR_TYPES` are kept for multi-word alias targets (campus-like types) and `POI_EMPLOYERS` names (office-like types); non-Latin names are dropped. Known HQ gaps (Overture has stores only): see `HQ_GAPS` in `test/poiAnchorHits.test.js`.
- Curated offices: `data/poi-curated/employers.csv` (HQ + major US sites of `POI_EMPLOYERS`, researched from company sites / filings / Wikipedia, geocoded with OSM Nominatim or the US Census geocoder; `source` column per row). Check: `npx tsx scripts/poi-curated-check.mjs` (known employer, unique `curated:` id, source URL, point in its state). `npm run sync:poi` puts them first in `data/poi/<st>.csv` and drops Overture rows of the same employer within ~300 m. `searchPoisByName` ranks a `curated:` row above other rows of the same place, so the client IndexedDB packs and `/api/poi/search` both prefer them.
- Coverage test: `test/poiAnchorHits.test.js` (first 1000 anchors per state hit top 1 by name; every alias hits; employers land in the HQ state).
- Homes near a POI: `poiHref(poi, miles)` → `/property/search?ne&sw&zoom` box search.
