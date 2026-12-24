# Geo model: design

| Doc    | Build | Owner                 | Depends on | Updated    |
| ------ | ----- | --------------------- | ---------- | ---------- |
| review | done  | application-developer | —          | 2026-12-24 |

Tasks: GEO-* in the [roadmap](../plan/roadmap.md). Steps: [guide](guide.md). Functions: [reference](reference.md).

## Goals (user)

1. A geo can be an **address**, so a POI, school or workplace becomes a geo.
2. An address geo can become its zip or city geo.
3. Any `lat,lng` finds the places it lies in. Needed for the current location, where only the point is known.

## One geo, two forms

| Form        | Known             | Missing part comes from        |
| ----------- | ----------------- | ------------------------------ |
| Named place | Type, names, path | `lat,lng` from local data      |
| Point       | `lat,lng`         | Names and path from boundaries |

Every finished geo has both. The type is the existing `Geo` in `helpers/types/geo.ts`: `address` and `school` are already kinds there, and `getGeoByPath` already reads `tx/austin/<street>_address`. Do not add a second type.

Built (GEO-01 to GEO-05); the functions are in the [reference](reference.md). Still true:

- The search index holds state, county, city, zip and neighborhood only.
- POIs, schools and workplaces stay separate rows; `toAddressGeo` turns one into a geo when needed.

## Address geo

```ts
toAddressGeo({ street, city, state, zip, lat, lng, name? }): Geo
// { type: 'address', address: '7700 W Parmer Ln', city: 'Austin', state: 'TX',
//   zipcode: '78729', lat, lng, name, path: 'tx/austin/7700-w-parmer-ln_address' }
```

| Source    | Street field  | Note                                                             |
| --------- | ------------- | ---------------------------------------------------------------- |
| POI       | `address`     | On the server only; the browser pack leaves it out to stay small |
| Workplace | `address`     | A POI row                                                        |
| School    | `street`      | Keeps its own `_school` link when it has a school id             |
| Listing   | `addressInfo` | `mapAddressToGeo` does this today                                |

### Where the data comes from

| Data      | Source                                                    | Local files                      | SOA call when a user searches |
| --------- | --------------------------------------------------------- | -------------------------------- | ----------------------------- |
| POI       | Overture Maps (open data)                                 | `data/poi/<st>.csv`              | No                            |
| Workplace | The same POI files, plus 291 offices researched by hand   | `data/poi-curated/employers.csv` | No                            |
| School    | NCES (open data): CCD public, PSS private, EDGE positions | `data/schools/<st>.csv`          | No                            |
| Listing   | SOA property API (`PROPERTY_API_DOMAIN`)                  | None                             | **Yes, always**               |

How to refresh the open data: [open-data-sync](../../open-data-sync.md).

**Unmarked data** in the school files (157,684 rows, counted 2026-12-23): values with no open source marked.

| Unmarked data                                      | Rows   |
| -------------------------------------------------- | ------ |
| Row without an NCES id                             | 5,532  |
| Row with an NCES id, but no NCES data merged       | 36,964 |
| Rating. NCES has none; the values no longer change | 83,846 |

- School ids keep their 7-digit form. They are in our URLs, so they stay.
- A school's boundary shape is not in our files. The map still asks the upstream boundary service (`GEO_BOUNDARY_DOMAIN`) for it.
- Homes near a school or POI: the point is ours, the homes come from the SOA property API.

### Rules

- No street: the geo becomes the zip or city around the point. No invented street.
- The street in the path is cleaned with `geoSlug`, like every other path part (`getAddressPath`).
- The path does not hold the position. A search around an address therefore uses the box link: `/property/search?sw&ne&zoom` ([standard](../links/standard.md)).
- An address path (`tx/austin/<street>_address`) names the place. Used as a search, it falls back to the zip, else the city.

## Going up

```
address / school -> zipcode      -> city -> county -> state
                 -> neighborhood -> city
```

`searchParentByGeo(geo, 'city')` returns the parent of that kind, or `null`. It reads the geo's own fields first, then local data, then its point. It only goes up: a city cannot become an address.

A zip can cover several cities. For an address, use the city in the address, not the main city of the zip.

## From a point to its places

```ts
searchGeoByPoint(lat, lng): Promise<{
	state, county, city, zipcode, neighborhood; // each Geo | null
	best: Geo; //                                  smallest useful: zip, else city, county, state
	exact: boolean; //                             false when found by distance
} | null>
```

1. Keep only boundaries whose outer box holds the point.
2. Test the point against those shapes (`inRing`, `helpers/stateBoundary.ts`).
3. Several matches of one kind: the smallest area wins.
4. No city: that is a real answer, the point is outside every city. Keep `city: null`; zip and county still answer.
5. No boundary smaller than a state holds the point (no files, or the index is not built yet): take the state from its shape, then the nearest centers **of that state**, with `exact: false`.
6. In no state: `null` (404). Outside the US nothing is guessed.

### State of a point

One function, `searchIndexedStateByPoint` (`helpers/stateBoundary.ts`), on the server and in the browser. The shapes come from the boundary files, else from `data/boundaries/states.json` in the repo.

- `exact: false` still has a certain `state`; only county, city and zip are guesses by distance.
- A point in no state but within **0.5 km** of a state line is that state. Reason: simplified coasts. Larger would take in Windsor (0.6 km from Michigan).
- Trade-off: a foreign point within 0.5 km of the US line (Tijuana or Juarez border strips) reads as US. A shore point farther than 0.5 km off its shape, with no boundary files, reads as outside.
- Checked 2026-12-24: 1,500 random US points agree with the county files except one, where the county file is wrong. Of 157,684 school points, 12 are in no state (small shore gaps and bad source points).
- States are simplified to 20% (other kinds 5%): at 5% the Florida Keys fall outside Florida.
- Offline browser: the state from the cached shapes, then the nearest center of it. An API "not found" is final.

Where it runs: on the server (`server/utils/searchGeoByPoint.ts`). The boundary files are about 72k files, 280 MB. Only their outer boxes stay in memory, built in the background at startup; a shape is read when needed. The browser asks `/api/geo/locate`; offline see "State of a point". Deploying the files: [geo-boundary.md](../../api/geo-boundary.md#deploy).

### Why not the nearest center

Measured before the build. `searchNearestGeoByPoint` takes the closest center point. A big place loses to a small neighbor. Measured on 2026-12-23 with every 10th Texas school (1,296 points):

| Question                                           | Nearest center | Boundary    |
| -------------------------------------------------- | -------------- | ----------- |
| Same zip as the school's address                   | 938 (72%)      | 1,167 (90%) |
| Same city as the boundary (1,105 points in a city) | 695 (63%)      | —           |

- 191 points are in no city. Nearest center names one anyway.
- The rest of the zip misses is not explained yet. Likely causes: zip shapes are census areas, not postal routes; shapes are simplified; some school addresses or points are wrong.
- Speed was no issue: about 0.05 ms a point with shapes in memory, Texas zip, city and county only.

### Limits

- Boundary files hold outer rings only: a hole (a town inside a city) matches both. The smallest-area rule covers it.
- Shapes are simplified. Close to a border the answer can be wrong.
- Neighborhoods: 2,276 files for 3,592 rows. Often `null`.
- The files are in `data-out/`, which git ignores. **A deploy must ship them**: [geo-boundary.md](../../api/geo-boundary.md#deploy).

## Privacy

A user's point is personal. Never store or log it. Send at most 3 decimals (about 100 m), as `/api/geo/locate` does. POI and school points are public: use them in full.

## Not included

Finding the position of any typed street address needs a geocoder. We have none. Without one, a typed address that matches no known POI or school searches its zip or city ([open question](../plan/open-questions.md)).
