# REQ-20261207-geo-profile: geo profile per geo instance (area, aka, tags, description, levels)

| Field | Value |
| --- | --- |
| Status | in-progress (pilot: Austin) |
| Owner (dev) | application-developer |
| Requested by | the user |
| Branch / PR | `master` |
| Release | not started |
| Related docs | `docs/geo-data.md` |

Depends on: the geo pack / stable ids (see "Related plan" below). Pilot: **Austin, TX**.

Goal: a rich profile per geo id, loaded separately from search (never in the search pack). Pilot: **Austin, TX** (city `ci:<austin id>`, Travis County, zips 787xx), then all cities.

## Profile shape (one JSON per geo, keyed by geo path: `data/geo-profile/<path>.json`)
```
{ id, aka[], tags[], description,
  basicInfo, realEstateMarket, demographics, economy, education, qualityOfLife,
  transportation, safety, taxesAndCosts, environment, development,
  sources: { field: {name, url, year} }, updatedAt }
```

## Todo
- [x] 1. **Schema:** `helpers/geoProfile.ts` with the types, plus a validator. Every number carries a source and a year.
- [~] 2. **basicInfo:** (pilot done: name, county, lat/lng, timezone, Census place GEOID, land/water area, Wikidata id, elevation)
  - name, aka, area (land/water sq mi), lat/lng, timezone, county, FIPS / place code, elevation.
  - Area: Census Gazetteer.
  - aka and description: Wikidata (aliases, and the short description or the first sentence of the Wikipedia summary).
- [~] 3. **aka:** Wikidata aliases + a hand-kept alias file `data/geo-aka.csv` (e.g. Austin → "ATX", "Live Music Capital"). Profile side done; feeding aliases into the search index waits for the geo pack.
- [ ] 4. **tags (highlights):** rules over the profile data, e.g.:
  - `top-schools` when the school rating is high
  - `major-hospital`, from the CMS Hospital General Information list
  - `university`, from the NCES IPEDS college list
  - `tech-hub`, from the industry mix in Census ACS / County Business Patterns
  - `low-crime`, `walkable`, `transit`
- [ ] 5. **realEstateMarket:** median price, $/sqft, inventory, days on market, trend. Source: the existing `/api` market SOA (`server/routes/api.soa.market.ts`).
- [x] 6. **demographics:** population, growth, median age, households, race/ethnicity mix, education attainment. Source: Census ACS 5-year API (free key).
- [ ] 7. **economy:** median household income, poverty rate, unemployment (BLS LAUS), top industries (ACS / CBP).
- [ ] 8. **education:** school count and rating (existing school SOA, `api.soa.school.ts`), colleges (NCES IPEDS), share with a degree (ACS).
- [~] 9. **qualityOfLife:**
  - Hospitals: CMS list, count and nearest.
  - Parks and libraries: OpenStreetMap Overpass, counts within the boundary.
  - Weather level from NOAA Climate Normals: average high/low, rain and snow days, mapped to a 1–5 level.
- [ ] 10. **transportation:**
  - Traffic level: ACS mean commute time and drive-alone share, mapped to a 1–5 level.
  - Transit: GTFS feeds (Austin: CapMetro).
  - Nearest airport: OpenStreetMap.
- [ ] 11. **safety:** violent and property crime per 100k. Source: FBI Crime Data Explorer API (free key), by the reporting police agency that covers the city.
- [ ] 12. **taxesAndCosts:** property tax rate (ACS median tax / median value), sales tax (state + local from the state comptroller table), cost of living (BEA Regional Price Parities by metro).
- [ ] 13. **environment:** air quality (EPA AirNow / AQS annual), flood risk (FEMA NFHL zones, share of area), heat days (NOAA).
- [ ] 14. **development:** building permits (Census Building Permits Survey, by place), population growth over 5 years (ACS).
- [ ] 15. **Script:** `scripts/sync-geo-profile.mjs --geo ci:<austin>`. It fetches each source, caches the raw responses, and writes the profile and a report of what is missing. Keys go in `.env.local`, and the script never logs them.
- [x] 16. **API:** `GET /api/geo/profile/<geo path>` (done; keyed by path, e.g. `tx/austin`). The /geo page shows the profile when you click a card.
- [ ] 17. **Check Austin by hand** against public numbers (Census QuickFacts), then run CA or TX in batch and look at the coverage report.

## Open points
- Weather and traffic levels: how the 1–5 thresholds are set (proposal: quantiles across all US cities).
- Wikidata text is CC0. Wikipedia summaries are CC BY-SA and need attribution. Prefer Wikidata.
- Real-time weather and traffic are out of scope. Levels are yearly or climate averages.

## Related plan

The geo pack, shared search, area sync and CSV maintenance are planned in the same session; the stable id scheme (`st:`, `co:`, `ci:`, `zp:`, `nb:`) comes from there.

## Pilot log (2026-12-07)
- `npm run sync:profile -- --state TX --city Austin` writes `data/geo-profile/tx/austin.json`.
- Done:
  - Census Gazetteer 2024 area (326.4 sq mi land, 6.6 sq mi water)
  - Wikidata Q16559: description, aka, elevation, state-capital and county-seat tags
  - hand-kept aliases in `data/geo-aka.csv` (ATX, Live Music Capital of the World, Silicon Hills)
- Raw responses are cached in `dist/geo-profile-raw/`. Delete that folder to refetch.
- Known issue: the simplemaps `population` for Austin (1.9M) is the urban-area figure, not the city's (~980k). Fix this in step 6 with Census ACS city population.
- Next: steps 6–8 (Census ACS: demographics, economy, education). They need a `CENSUS_API_KEY` in `.env.local`.
- Census ACS 5-year 2024 added (`CENSUS_API_KEY` in `.env.local`). Austin now has:
  - population 979,539 (replaces the CSV's 1.9M urban-area figure)
  - median age 34.7, median household income $93,658, poverty 12%, unemployment 4.7%
  - bachelor's degree or higher 59.6%
  - median home value $555,300, median rent $1,729, owner-occupied 43.4%
  - mean commute 23.7 min, drive alone 56%, transit 2%, work from home 30.7%
  - effective property tax 1.44%, 5-year growth 3%
- Partly done by ACS: step 7 (no top industries yet), step 8 (no schools or colleges yet), step 10 (no traffic level yet), step 12 (no sales tax or cost of living yet), step 14 (no building permits yet).
- The `major-metro` tag now uses the city population, so Austin (under 1M) no longer gets it. Decide whether the threshold should use the metro population instead.
- Next: step 9 (weather level, NOAA), step 11 (crime, FBI key), and hospitals and colleges (CMS, IPEDS).
- Weather added (step 9, partial: hospitals, parks and libraries are still to do). Source: NOAA Climate Normals 1991–2020, from the nearest station within about 30 km that records temperature and rain (Austin: Camp Mabry, about 2 km away). Austin:
  - average 70°F, summer high 95.9°F, winter low 43.7°F
  - 123 days a year at 90°F or above, 12 freezing days
  - 36 in of rain on 50 rainy days, 0.2 in of snow
  - **weather level 4 of 5**
- Weather level rule (`weatherLevel` in `helpers/geoProfile.ts`): extreme days = hot days (90°F+) + freezing days + inches of snow. Levels 1–5 at the limits 30 / 60 / 100 / 150. These limits are provisional; switch to quantiles once many cities are synced.
- Colleges added (step 8). Source: the IPEDS 2024 directory through the Urban Institute Education Data API (no key). Only active, degree-granting colleges count. Austin: 15 colleges, 10 of them four-year, 2 large (UT Austin, Austin Community College). This adds the `university` tag.
- Hospitals (step 9): the CMS API refuses scripted requests (HTTP 403 Access Denied), and we do not work around that.
  - The script reads a hand-downloaded `data/sources/cms-hospitals.csv` instead (from https://data.cms.gov/provider-data/dataset/xubh-q36u).
  - Fields: hospitals, emergencyHospitals, childrensHospitals, topRatedHospitals (CMS 4–5 stars), hospitalNames. The `major-hospitals` tag needs 3 or more emergency hospitals.
  - Rejected alternative: a third-party copy of the HIFLD hospital data on ArcGIS. It works, but its data is from 2017.
  - Open: who downloads the CMS file, and how often (CMS updates it quarterly).
- Stable facts added:
  - From Wikidata: founded year, area codes, website, sister cities, top 10 landmarks. Landmarks are places in the city with coordinates, ranked by how many Wikipedia languages cover them; businesses, events, periodicals, neighborhoods, CDPs and people are left out.
  - From the Census geocoder: the metro area (CBSA), plus the metro population from ACS.
  - Austin: founded 1835, area code 512, austintexas.gov, 10 sister cities, metro "Austin-Round Rock-San Marcos, TX Metro Area" with 2,426,592 people, landmarks from Circuit of the Americas to the Texas State Capitol.
- Tags:
  - `major-metro` now uses the metro population (1M+), so Austin has it again.
  - New `international` tag: 3 or more sister cities.
- `sources` is now a list per field, so aka credits both Wikidata and the hand-kept list (`addSource`).
