# Geoarea id lookups

> **Retired (2026-12-14):** `scripts/sync-geo.mjs` and `npm run sync:geo` are removed; `GEOAREA_API_DOMAIN` is no longer used. The upstream ids in `data/csv/*.csv` are frozen. This doc is historical.

> **Runtime status (DS-62):** the server no longer calls these endpoints. `getGeoIds(geo, getGeoData())` in `helpers/geo.ts` reads the ids from local data (`cityId`, `countyId`, `nbhdId` filled by `npm run sync:geo`, see [../geo-data.md](../geo-data.md)). Same return shape; missing id → 0; no cache needed. Sections 2 to 7 are the upstream reference used by the sync only.

Verified 2026-12-01 on the geoarea **stage** host (DS-02). Sample: Austin TX, zip `78744`, nbhd "Southeast Austin".

## 1. Summary

- **Purpose:** turn our geo path (`tx/austin`, `tx/78744`, `tx/austin/southeast-austin_neighborhood`) into upstream ids: `cityId`, `countyId`, `nbhdId`. These ids feed market statistics and city schools.
- **Base URL:** `{GEOAREA_API_DOMAIN}` (includes the service path prefix).
- **Cache:** none; ids are local data.
- **Used by:** geo search pages (city / zip / nbhd), detail "more", trends page (DS-12, DS-21).

## 2. Auth and config

| Item   | Value                                                                        |
| ------ | ---------------------------------------------------------------------------- |
| Header | `X-MData-Key: <SOA_API_KEY>`                                                 |
| Env    | `GEOAREA_API_DOMAIN`, `SOA_API_KEY`                                          |
| Config | none in the server; `scripts/sync-geo.mjs` reads the env vars               |

## 3. Endpoints

| Method | Path                                                                               | Gives                           | Used                                                   |
| ------ | ---------------------------------------------------------------------------------- | ------------------------------- | ------------------------------------------------------ |
| GET    | `/citybaseurl/{city}-{st}/city`                                                    | city `id`, `countyId`           | planned (DS-12)                                        |
| GET    | `/postalcodes/{zip}`                                                               | `cityId`, `countyId`            | planned (DS-12)                                        |
| GET    | `/match/citynameurl/{city}/statecode/{st}/neighborhoodnameurl/{nbhd}/neighborhood` | nbhd `id`, `cityId`, `countyId` | planned (DS-12, nbhd pages)                            |
| GET    | `/city/{id}/nearbycities`                                                          | nearby cities                   | no: local geo data by lat / lng (`getNearbyCityLinks`) |

## 4. Contract

### 4.1 `GET /citybaseurl/{city}-{st}/city` — verified

- `{city}-{st}`: lowercase, spaces → `-`, then `-` + state code. Example `austin-tx`, `round-rock-tx`.
- Same string as `getCityPath` output reordered: our `tx/austin` → `austin-tx`.

```bash
curl -s -m 15 -H "X-MData-Key: $KEY" "$DOMAIN/citybaseurl/austin-tx/city"
# $DOMAIN = value of GEOAREA_API_DOMAIN
```

| Field                  | Type           | Sample                                |
| ---------------------- | -------------- | ------------------------------------- |
| `id`                   | number         | `56860`                               |
| `countyId`             | number         | `56859`                               |
| `name` / `displayName` | string         | `Austin`                              |
| `stateCode`            | string         | `TX`                                  |
| `countyName`           | string         | `Travis County`                       |
| `cityBaseUrl`          | string         | `austin-tx`                           |
| `location`             | `{ lat, lng }` | `{ "lat": 30.2986, "lng": -97.7541 }` |
| `type`                 | string         | `CITY`                                |

Plus ~20 `sitemap*Url` strings (ignore). Unknown city → 404 JSON. ~0.3–0.45 s, 1.6 KB.

### 4.2 `GET /postalcodes/{zip}` — verified

```bash
curl -s -m 15 -H "X-MData-Key: $KEY" "$DOMAIN/postalcodes/78744"
```

| Field                                 | Type           | Sample      | Note                                                  |
| ------------------------------------- | -------------- | ----------- | ----------------------------------------------------- |
| `id`                                  | number         | `61374`     | geoarea zip id. **Do not** send to market statistics. |
| `code` / `name`                       | string         | `78744`     | the value market statistics wants                     |
| `cityId`                              | number         | `56860`     | preferred city                                        |
| `countyId`                            | number         | `56859`     |                                                       |
| `cityName`                            | string         | `Austin`    |                                                       |
| `cityBaseUrl`                         | string         | `austin-tx` |                                                       |
| `location`                            | `{ lat, lng }` |             |                                                       |
| `listingsCount`, `listingMedianPrice` | number         | `0`         | always 0 here, do not use                             |

Unknown zip (`00000`) → 404 JSON. ~0.4 s, 1.2 KB.

### 4.3 `GET /match/citynameurl/{city}/statecode/{st}/neighborhoodnameurl/{nbhd}/neighborhood` — verified

URL-name format = our path segment without `_neighborhood`: lowercase, spaces → `-` (same as `getNeighborhoodPath` in `helpers/geo.ts`).

| `{nbhd}` sent        | Status                 |
| -------------------- | ---------------------- |
| `southeast-austin`   | 200                    |
| `Southeast-Austin`   | 200 (case-insensitive) |
| state `TX` or `tx`   | 200                    |
| `southeast_austin`   | 404                    |
| `southeast%20austin` | 404                    |
| unknown name         | 404 JSON               |

```bash
curl -s -m 15 -H "X-MData-Key: $KEY" \
  "$DOMAIN/match/citynameurl/austin/statecode/tx/neighborhoodnameurl/southeast-austin/neighborhood"
```

| Field                      | Type           | Sample             |
| -------------------------- | -------------- | ------------------ |
| `id`                       | number         | `74091`            |
| `cityId`                   | number         | `56860`            |
| `countyId`                 | number         | `56859`            |
| `name` / `displayName`     | string         | `Southeast Austin` |
| `nameForUrl`               | string         | `southeast-austin` |
| `location`                 | `{ lat, lng }` |                    |
| `type`                     | string         | `M_NEIGHBORHOOD`   |
| `baseUrl`, `listingsCount` | null           |                    |

One call gives all three ids for a nbhd page. ~0.3 s, 1.2 KB.

## 5. Behavior notes

- Errors: `404 { timestamp, status, error, path }`. Section hidden when the sync cannot get an id.
- One slow outlier seen (7 s on a 404). Timeout from `SOA_TIMEOUT` covers it.
- Zip page → `/postalcodes/{zip}` (1 call). City page → `/citybaseurl` (1 call). Nbhd page → `/match/...` (1 call). Never chain two.
- Detail page: listing already has city / zip / nbhd names → same lookups, run in `Promise.all`.

## 6. Mapping table (`helpers/geo.ts`, extend)

| Upstream                                 | Our field                 | Transform                                 |
| ---------------------------------------- | ------------------------- | ----------------------------------------- |
| city `id` / zip `cityId` / nbhd `cityId` | `geoIds.cityId`           | number                                    |
| `countyId`                               | `geoIds.countyId`         | number                                    |
| zip `code`                               | `geoIds.zipcode`          | string, 5 digits                          |
| nbhd `id`                                | `geoIds.nbhdId`           | number                                    |
| missing                                  | `0`                       | placeholder accepted by market statistics |
| city `name` / zip + nbhd `cityName`      | `geoIds.geo.city`         | display name for market and links         |
| `countyName`                             | `geoIds.geo.county`       | display name                              |
| nbhd `name`                              | `geoIds.geo.neighborhood` | display name                              |

`geoIds.geo` is the standard geo object (`helpers/geo.ts`): the page geo from `getGeoByPath` plus the names above and `path`.

## 7. Example code

```ts
// Reference only (sync script); removed from the server in DS-63
export function getCityByBaseUrl(city: string, state: string) {
	const baseUrl = `${city.toLowerCase().replace(/\s+/g, '-')}-${state.toLowerCase()}`;
	return fetchFromGeoarea('GET', `/citybaseurl/${encodeURIComponent(baseUrl)}/city`);
}

export function getPostalCode(zip: string) {
	return fetchFromGeoarea('GET', `/postalcodes/${encodeURIComponent(zip)}`);
}

export function getNeighborhoodMatch(city: string, state: string, nbhd: string) {
	const slug = (s: string) => s.toLowerCase().replace(/\s+/g, '-');
	return fetchFromGeoarea(
		'GET',
		`/match/citynameurl/${slug(city)}/statecode/${state.toLowerCase()}/neighborhoodnameurl/${slug(nbhd)}/neighborhood`,
	);
}
```

```ts
// helpers/geo.ts — geo = page geo from getGeoByPath (type, state, zipcode)
export function mapGeoIds(raw: any, geo: any) { // replaced by getGeoIds(geo, data)
	if (!raw?.type) return null;
	const isCity = raw.type === 'CITY';
	const isNbhd = /NEIGHBORHOOD$/.test(raw.type);
	const place = { ...geo, city: isCity ? raw.name : raw.cityName, county: raw.countyName };
	if (isNbhd) place.neighborhood = raw.name;
	place.path = getPathByGeo(place);
	return {
		cityId: Number(isCity ? raw.id : raw.cityId) || 0,
		countyId: Number(raw.countyId) || 0,
		zipcode: raw.type === 'POSTAL_CODE' ? String(raw.code) : 0,
		nbhdId: isNbhd ? Number(raw.id) || 0 : 0,
		geo: place, // standard geo object; empty names are omitted in the real mapper
	};
}
```

`type` values verified: city `CITY`, zip `POSTAL_CODE`, nbhd `M_NEIGHBORHOOD` (prefix may vary by nbhd size, so match the suffix).

No new route (REQ §4).

## 8. Downstream impact

- Ids only flow into server calls (market, schools). No client field depends on them.
- Wrong zip id (geoarea `id` instead of `code`) → market shows another zip's data with no error.

## 9. Open questions and risks

- `GEOAREA_API_DOMAIN` (in `.env.local`) is the internal load balancer; it needs the VPN and the `/geoarea` path prefix (without it every call is 404). Checked 2026-12-01: Austin, 78744 and Southeast Austin return the same ids as the earlier host.
- Offline alternative (DS-60): bulk per-state endpoints (`/state/{ST}/cities`, `/counties`, `/postalcodes`, `/city/{id}/neighborhoods`) fill id columns in the local CSVs, so pages need no call. Design, match rules and coverage: [../geo-data.md](../geo-data.md). The runtime lookups were removed in DS-62 / DS-63.
- `/state/{ST}/postalcodes` returns one row per (zip, city); pick `cityType: preferred`.
