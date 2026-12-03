# Market statistics API

Verified 2026-12-01 (DS-02). Sample: Austin TX, cityId `56860`, countyId `56859`, zip `78744`, nbhdId `74091`.

## 1. Summary

- **Purpose:** median list price, price per sqft, days on market and inventory per month, by city / county / zip / neighborhood.
- **Base URL:** `{MARKETSTATISTICS_API_DOMAIN}` (includes the service path prefix; no trailing slash).
- **Environment:** verified against the host currently set in `MARKETSTATISTICS_API_DOMAIN`. The stage host built from the geoarea stage pattern did not answer (timeout / 503). Confirm the env of that host with the user.
- **Used by (REQ §2, §18.4):**
  - `dpp-data3` → market tiles + FAQ text on geo search (city / zip / nbhd) and property detail (`GET /api/geo-section/market`).
  - `*-statistics-monthly-data-v2` → trends page charts (period switch).

## 2. Auth and config

| Item   | Value                                                                               |
| ------ | ----------------------------------------------------------------------------------- |
| Header | `X-MData-Key: <SOA_API_KEY>` (no key → `401 APP_KEY_INVALID`)                       |
| Env    | `MARKETSTATISTICS_API_DOMAIN`, `SOA_API_KEY`                                        |
| Config | `config.marketstatisticsApiDomain` (planned, DS-03)                                 |
| Fetch  | `fetchFromSoa(config.marketstatisticsApiDomain, 'GET', path)` → `null` on any error |

## 3. Endpoints

| Method | Path                                                                                                 | Purpose                            | Used                   |
| ------ | ---------------------------------------------------------------------------------------------------- | ---------------------------------- | ---------------------- |
| GET    | `/dpp-data3/{cityId}/{zipcode}/{nbhdId}/{countyId}/{months}`                                         | 4 geos × 6 months in one call      | planned (DS-13)        |
| GET    | `/{geo}-statistics-monthly-data-v2/metric/{trendMetric}/listingtype/{listingType}/{id}/{timePeriod}` | one metric, one geo, up to 5 years | planned (DS-21 trends) |

## 4. Contract

### 4.1 `GET /dpp-data3/{cityId}/{zipcode}/{nbhdId}/{countyId}/{months}` — verified

| Param      | Type   | Notes                                                                      |
| ---------- | ------ | -------------------------------------------------------------------------- |
| `cityId`   | int    | geoarea city `id`. `0` → empty city list.                                  |
| `zipcode`  | string | **5-digit postal code** (`78744`), **not** the geoarea zip `id` (`61374`). |
| `nbhdId`   | int    | geoarea neighborhood `id`.                                                 |
| `countyId` | int    | geoarea `countyId`.                                                        |
| `months`   | int    | **Ignored.** 1, 6, 12, 24 all return 6 months. Send `6`.                   |

**Placeholder rule (city page, no zip / nbhd): send `0`.**

| zip / nbhd sent            | Status | Result                             |
| -------------------------- | ------ | ---------------------------------- |
| `78744` / `74091`          | 200    | 4 lists × 6                        |
| `0` / `0`                  | 200    | city + county × 6; zip + nbhd `[]` |
| `-1` / `-1`                | 200    | same as `0`                        |
| `0` / `74091`              | 200    | city, county, nbhd                 |
| `78744` / `0`              | 200    | city, county, zip                  |
| `null` / `null`            | 400    | `INVALID_REQUEST`                  |
| empty segment (`//`)       | 400    | Bad Request                        |
| unknown cityId, county `0` | 200    | all 4 lists `[]`                   |

```bash
curl -s -m 15 -H "X-MData-Key: $KEY" "$DOMAIN/dpp-data3/56860/0/0/56859/6"
# $DOMAIN = value of MARKETSTATISTICS_API_DOMAIN
```

Response (latency ~0.3 s, ~2–5 KB):

| Field                                 | Type                                                               |
| ------------------------------------- | ------------------------------------------------------------------ |
| `dailyCityStatisticsList`             | `Stat[]` (6, oldest first)                                         |
| `dailyCountyStatisticsList`           | `Stat[]`                                                           |
| `dailyZipcodeStatisticsList`          | `Stat[]` (`[]` when zip `0`)                                       |
| `dailyNeighborhoodStatisticsList`     | `Stat[]` (`[]` when nbhd `0`)                                      |
| `Stat.monthYear`                      | string `YYYY/MM`                                                   |
| `Stat.allTypeMedianListPrice`         | number                                                             |
| `Stat.allTypeMedianPricePerSqftHouse` | number                                                             |
| `Stat.allTypeMedianDom`               | number (days)                                                      |
| `Stat.allTypeTotalInventory`          | number                                                             |
| `Stat.allTypeDistressedPercent`       | number — **do not use** (100.0 for every geo / month on this host) |

```json
{
	"dailyCityStatisticsList": [
		{
			"monthYear": "2026/06",
			"allTypeMedianListPrice": 575192.0,
			"allTypeMedianPricePerSqftHouse": 308.0,
			"allTypeMedianDom": 68.0,
			"allTypeTotalInventory": 7248.0,
			"allTypeDistressedPercent": 100.0
		},
		{
			"monthYear": "2026/11",
			"allTypeMedianListPrice": 525000.0,
			"allTypeMedianPricePerSqftHouse": 283.0,
			"allTypeMedianDom": 97.0,
			"allTypeTotalInventory": 6547.0,
			"allTypeDistressedPercent": 100.0
		}
	],
	"dailyCountyStatisticsList": [],
	"dailyZipcodeStatisticsList": [],
	"dailyNeighborhoodStatisticsList": []
}
```

### 4.2 `GET /{geo}-statistics-monthly-data-v2/metric/{trendMetric}/listingtype/{listingType}/{id}/{timePeriod}` — verified

**Verdict: works** with lowercase `trendMetric` / `listingType`. Earlier 404s = uppercase enums.

| Param         | Values                                                                          | Notes                                          |
| ------------- | ------------------------------------------------------------------------------- | ---------------------------------------------- |
| `geo`         | `city`, `county`, `zipcode`, `neighborhood`                                     | all 4 verified                                 |
| `trendMetric` | `medianlistprice`, `medianpricepersqft`, `inventory`, `mediansize`, `mediandom` | **lowercase only**; uppercase / unknown → 404  |
| `listingType` | `all`, `condo`, `single`                                                        | lowercase only                                 |
| `id`          | city / county / nbhd `id`; zip = **5-digit postal code**                        | unknown id → 404                               |
| `timePeriod`  | `L6M`, `L1Y`, `L2Y`, `L3Y`, `L5Y`                                               | case-insensitive; unknown value → silently L6M |

Months returned (ends at last **full** month):

| Period | Points |
| ------ | ------ |
| `L6M`  | 5      |
| `L1Y`  | 11     |
| `L2Y`  | 23     |
| `L3Y`  | 35     |
| `L5Y`  | 59     |

```bash
curl -s -m 15 -H "X-MData-Key: $KEY" \
  "$DOMAIN/city-statistics-monthly-data-v2/metric/medianlistprice/listingtype/all/56860/L1Y"
```

Response (~0.3 s, 0.4–4 KB). Keys depend on `geo`:

| geo          | List key                  | Id key in item             |
| ------------ | ------------------------- | -------------------------- |
| city         | `currentCityData`         | `cityId` (number)          |
| county       | `currentCountyData`       | `countyId` (number)        |
| zipcode      | `currentZipcodeData`      | `zipcode` (string)         |
| neighborhood | `currentNeighborhoodData` | `neighborhood` (string id) |

Every item has `monthYear` (`YYYY/MM`) and `dataOfSpecificMetric` (number). A `comparable{Geo}Data` key is always `[]`.

```json
{
	"comparableCityData": [],
	"currentCityData": [
		{ "cityId": 56860, "dataOfSpecificMetric": 550000, "monthYear": "2026/06" },
		{ "cityId": 56860, "dataOfSpecificMetric": 518350, "monthYear": "2026/10" }
	]
}
```

## 5. Behavior notes

- Zip is always the postal code. Sending the geoarea zip `id` returns **200 with another zip's data** (silent wrong data).
- `dpp-data3` includes the current partial month (`2026/11`); v2 stops at the last full month (`2026/10`). Values for the same month differ (different aggregation). Do not mix the two sources in one chart.
- `dpp-data3` never 404s for unknown ids: lists come back `[]`. v2 returns 404.
- `dpp-data3` "months" segment does nothing; always 6.
- v2 is one metric per call: a 4-metric chart = 4 calls (run in `Promise.all`).
- Numbers are floats in `dpp-data3` (`575192.0`), ints in v2.
- Errors are JSON: `{ timestamp, status, error, path }` (404/400) or `{ error: { type, message } }` (400/401).

## 6. Mapping table (`helpers/market.ts`, new, REQ §5)

| Upstream                                                | Our field                | Transform                                                 |
| ------------------------------------------------------- | ------------------------ | --------------------------------------------------------- |
| `daily{City,County,Zipcode,Neighborhood}StatisticsList` | `MarketTrend.lines[]`    | skip empty lists; `name` = geo display name from page geo |
| `Stat.monthYear`                                        | `MarketTrend.months[]`   | from first non-empty list                                 |
| `allTypeMedianListPrice`                                | `lines[].listPrice[]`    | `Math.round`                                              |
| `allTypeMedianDom`                                      | `lines[].dom[]`          | `Math.round`                                              |
| `allTypeMedianPricePerSqftHouse`                        | `lines[].pricePerSqft[]` | `Math.round`                                              |
| `allTypeTotalInventory`                                 | `lines[].inventory[]`    | `Math.round`                                              |
| `allTypeDistressedPercent`                              | —                        | dropped                                                   |
| v2 `current{Geo}Data[].dataOfSpecificMetric`            | trends chart series      | one series per metric call                                |

Line order: nbhd → zip → city → county (most local first; tiles read `lines[0]`).

## 7. Example code

Fetch (new `server/routes/api.soa.market.ts`, no router, REQ §4):

```ts
import config from '../config.js';
import { fetchFromSoa } from '../controllers/realestate.js';

/** zipcode = 5-digit postal code or 0; nbhdId = geoarea id or 0. Returns null on error. */
export function getMarketData(
	cityId: number,
	zipcode: string | 0,
	nbhdId: number,
	countyId: number,
) {
	const path = `/dpp-data3/${cityId || 0}/${zipcode || 0}/${nbhdId || 0}/${countyId || 0}/6`;
	return fetchFromSoa(config.marketstatisticsApiDomain, 'GET', path);
}

export function getMarketTrend(
	geo: 'city' | 'county' | 'zipcode' | 'neighborhood',
	id: string | number,
	metric: string,
	listingType = 'all',
	period = 'L1Y',
) {
	const path = `/${geo}-statistics-monthly-data-v2/metric/${metric}/listingtype/${listingType}/${encodeURIComponent(id)}/${period}`;
	return fetchFromSoa(config.marketstatisticsApiDomain, 'GET', path);
}
```

Mapper sketch (`helpers/market.ts`):

```ts
const LISTS = [
	['dailyNeighborhoodStatisticsList', 'neighborhood'],
	['dailyZipcodeStatisticsList', 'zipcode'],
	['dailyCityStatisticsList', 'city'],
	['dailyCountyStatisticsList', 'county'],
] as const;

// geo = standard geo object (helpers/geo.ts): its neighborhood / zipcode / city / county are the names
export function mapMarketTrend(raw: any, geo: Record<string, any>): MarketTrend | null {
	const lines = LISTS.map(([key, field]) => ({
		field,
		list: Array.isArray(raw?.[key]) ? raw[key] : [],
	}))
		.filter((l) => l.list.length)
		.map(({ field, list }) => ({
			name: geo[field] || field,
			listPrice: list.map((s: any) => Math.round(s.allTypeMedianListPrice)),
			dom: list.map((s: any) => Math.round(s.allTypeMedianDom)),
			pricePerSqft: list.map((s: any) => Math.round(s.allTypeMedianPricePerSqftHouse)),
			inventory: list.map((s: any) => Math.round(s.allTypeTotalInventory)),
		}));
	if (!lines.length) return null;
	const first = LISTS.map(([k]) => raw[k]).find((l) => Array.isArray(l) && l.length);
	return { months: first.map((s: any) => s.monthYear), lines };
}
```

No own route / Swagger (REQ §4). Data reaches the client through SSR state and `GET /api/geo-section/market` (see [geo-sections.md](geo-sections.md)) → `{ market }`.

## 8. Downstream impact

- `MarketTrend` feeds tiles, price links and FAQ text (`data/comps/market.js`). A missing list hides that line only. All lists empty → mapper returns `null` → section hidden.
- Field renames upstream break only `helpers/market.ts`; keep the mapper the single reader.

## 9. Open questions and risks

- Host env not confirmed (stage vs other). Ask the user.
- `allTypeDistressedPercent` is unusable.
- Stage data quality may differ from production.
