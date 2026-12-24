# Geo data sync (local ↔ geoarea)

DS-60 design. Verified live 2026-12-01 on the stage geoarea (TX, CA). Goal: add upstream ids to the local CSVs offline, so pages never call geoarea at runtime (REQ §21).

## 1. Summary

- Local geo = `data/csv/*.csv`, loaded by `data/index.js` (`getGeoData()`).
- Upstream ids are frozen in `data/csv/*.csv`; `npm run sync:geo` was removed 2026-12-14 (no `GEOAREA_API_DOMAIN`).
- Output = new id columns in the existing CSVs, committed, reviewed as a diff.
- Contract notes for the three single-lookup endpoints: [api/geoarea-ids.md](api/geoarea-ids.md).
- All open-data sync steps (geo, school, POI) and order: [open-data-sync.md](open-data-sync.md).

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

## 6. Script `npm run sync:geo` (removed 2026-12-14, historical)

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
- Duplicate local city slugs in one state (`liberty`, `lakeside`, `palmer`, ...): two local rows can map to one upstream id (TX 3, CA 7). `searchCenterByGeo` returns the first (highest population). Sync gives both rows the same id; flag in report.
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

- `GET /api/geo/manifest` → `{ format, states: { TX: <version> }, profiles: ['tx/austin'] }` (version = hash of the state's rows; `profiles` = geo paths with a `data/geo-profile` record, listed once at server start).
- `GET /api/geo/pack/:state?v=<version>` (the version in the URL keeps the 1-day browser cache correct) → `{ format, state, version, rows }`. Row: `[typeIndex, name, path, lat, lng, population, parent]`.
- Client: `client/src/utils/geoCache.ts` stores each state pack in IndexedDB via localforage (`vue-cui` / `geo`, key = state code).
  `loadGeo()` reads the stored packs into memory; `syncGeo()` downloads only states whose version changed (4 in parallel) and drops removed states.
- Search: `helpers/geoQuery.ts` (`searchGeosByText`), shared code. The `/geo` page always searches the local copy; it calls `/api/geo` only while nothing is stored yet.
- Noisy input: numbers other than a 3–5 digit zip, and words like "homes", "for sale", "near" are dropped. A 2-letter state code counts only as the last place word or after a comma, and only boosts the score.
- Bump `GEO_PACK_FORMAT` when the row shape changes; clients then ignore and re-download old packs.

School data (`data/schools/<st>.csv`, `npm run sync:schools`), its `/api/school/*` pack API and school search: [api/school.md](api/school.md). Same manifest/pack flow as above.

## Data levels and location (REQ-20261212-geo-levels-location)

| Level       | Data                                            | Size (gzip)     | Loaded                          |
| ----------- | ----------------------------------------------- | --------------- | ------------------------------- |
| L1 main geo | state, county, city, zip, neighborhood (71,690) | 1.6 MB all US   | full sync on `/geo` (`syncGeo`) |
| L2 school   | `data/schools/<st>.csv`                         | ~0.3 MB / state | per state (`syncSchools`)       |
| L2 anchors  | `data/poi/<st>.csv`                             | CA 1.9 MB       | per state (`syncPois`)          |

- All POIs (Overture, 17.6M rows) stay server-side in PostGIS; L2 only takes slices near the user's geo.
- **User location** (no button; asked when a query needs the user's place, `client/src/utils/userLocation.ts`): Geolocation API (lat/lng only) → `searchGeoItemByPoint`: `GET /api/geo/locate?lat&lng` (3 decimals, by boundary), offline the state from the cached shapes, then `searchNearestGeoByPoint` inside it (outside the US: a toast, no guess). It then syncs that state's school + anchor packs. The located city is the place of a query that names none. Only the city name is kept (sessionStorage); the point stays in memory for the page (`userPoint()`). A "near me" query adds a "Near you · N mi" link (homes within 2 mi of the point, or the typed radius). Denied / unavailable: a notice asks to allow location.
- **Prefetch:** `/property/<st>/…` pages add `<link rel="prefetch">` for that state's school and anchor packs (`packVersion` in `server/routes/api.ts`).
- **Query animation:** a query's parse + results animation fits `SCENE_CONFIG.queryBudgetMs` (2000 ms); the real work runs during it.
- **Idle globe:** the background dots form a slowly turning globe only while the input is empty and no result is shown (`ambient.ts`, `gather`). Once the user types or a search ran, they stay scattered.
- **POI pin on the search page:** a `poiId` search shows the POI's name and full address in the map info (`poiPin` in `server/controllers/property.ts`), e.g. "1801 E 6th St, Austin, TX 78701". `Near …` means the source had no street line; see [open-data-sync.md](open-data-sync.md).

## Geo page (`/geo`, canvas + results; `/geo/canvas` redirects)

- Layout: landscape → canvas left, result cards right (max 460px); portrait → canvas full width, cards in a horizontal carousel on top (max 200px, hidden while empty).
- Canvas look (2026-12-08): no row labels (`01 ACTIVE` ...), no row rules, no graph box outline; label gutter 28px. School results: group in the results plus the top 3 schools as link nodes ([api/school.md](api/school.md)).
- Cards are `searchGeosByTextOffline` results for each resolved place; final geos are outlined, a click opens the detail panel.

A full-screen canvas report for one free-text query (REQ-20261207-geo-canvas). The old `/geo` page is unchanged.

- **Page:** `client/src/pages/GeoCanvas.vue`. Pure query logic (no DOM, no storage) is in `helpers/geoCanvas/`: `extract.ts` (text → chips, `hasSignal`) and `filterLinks.ts` (chips → listing links); tests call them directly. UI pieces (scene, query machine, NLP worker, learning in localStorage) are in `client/src/components/geoCanvas/`. Styles in `client/src/pages/GeoCanvas.scss`, and the vocabulary in `data/comps/geoCanvasVocab.js`.
- **Input:** a real `<input>` sits invisibly over line 03 (raw). The canvas mirrors its value and selection every frame.
- **Pipeline** (`queryMachine.ts`):
  1. Enter, or 2 s with no typing, starts the run.
  2. `nlpWorker.ts` adds part-of-speech tags with winkNLP. It runs lazily in a Web Worker and is the only chunk with wink in it.
  3. `extract.ts` builds the chips: metrics, dimensions, ranges and corrections against the vocabulary and geo name words. Only corrections that became a keyword are shown, and the raw text is never changed.
  4. Places come from the geo index (`searchGeoCandidatesByWords` and `pickGeoMentions` in `helpers/geoQuery.ts`), never from word shape. Any run of words that is a full geo name is a candidate. Each candidate is scored by population, plus 3 when its state is also named, plus 0.5 for a city; a neighborhood counts as small. Mentions below 4, or more than 1.5 behind the best, are dropped, and state mentions join the place they locate. So in "so happy … tx … austin … teaxs" the result is Austin, TX, and Happy, TX is dropped. The 20 noisy sentences in `test/fixtures/geoCanvasSentences.js` pin this down.
  5. A result is clickable when the manifest lists its profile.
- **Graph:** query chips are the top row. Geo nodes sit on a centered grid with even gaps (`orderLayout` in `projection.ts`): lat orders the rows (north on top), lng orders each row (west on the left); real distance is ignored. Dots run from chip to geo to parents.
- **Filters:** `filterLinks.ts` uses `helpers/filter.ts` query strings. A metric links only when the profile has the number to compare with.
- **Tokens:**
  - `tokens.ts` estimates tokens for the raw input and for what the active line sends: the matched geo labels.
  - The graph footer shows the raw count live, then the sent and saved counts.
  - Each time the active line refreshes, a "−N tokens" bubble rises from line 03 and fades out.
- **Motion:**
  - All numbers are in `SCENE_CONFIG` (`geoCanvas/config.ts`): `speed`, `motion` timings, node `radius`, `halo`, `ring`, `line` widths, `comet` and `layout` gaps. Colors are the `--gc-*` tokens in `client/src/pages/GeoCanvas.scss` (`--gc-node`, `--gc-link`, `--gc-link-hot`, `--gc-comet`). Motion follows the mage_thesaurus word-graph style.
  - Links grow out and retract, and nodes pop in as particles gather into them.
  - Soft halos flare when the light arrives, and slow comets travel the links. Nodes are white; only matched nodes glow.
  - Rendering is throttled: 30 fps while busy, 12 fps when idle; glides are time-based.
- **Filters on the bench** (`extract.ts`, whitelist = `helpers/filter.ts` fields via `data/comps/geoCanvasVocab.js`):
  - Shorthand: `3 beds`, `3br`, `3bd2ba`, `2b 2b` (first `b` = bed, second = bath), `3x2`, `300k-500k`, `under 600k`.
  - Property types (incl. multi family, mobile home), status (rental, sold) and flags (photos, new construction, open house).
  - `benchChips` keeps resolved places, non-empty filters and metrics with profile data; modifiers ("near", "best") stay in `chips` for filter links only.
  - Graph: every filter / metric chip links to every final geo on the active line.
  - Link nodes: each final geo grows one node per actionable filter link (`buildFilterLinks`, plus "all filters") in a row under it; a click opens the `/property/<path>?<query>` link in a new tab. Gaps: `layout.linkGapX/Y` in `config.ts`.
  - Every `helpers/filter.ts` field has keywords: price / bed / bath min and max ("at most 2 beds", "between 300k and 500k", "1.2 million"), all 7 property types, status, and the photo / new construction / open house flags.
  - Intents (`INTENTS` in `geoCanvasVocab.js`): budget / luxury → price vs the geo's median home value; investment → multi family; family → 3+ beds; studio → 0 beds; spacious → 4+ beds. Center / quiet / growth / deal / foreclosure have no `/property` URL field yet: they show on the bench and their link is reference only, naming the upstream field they need (`needs`).
  - Tokens: numbers stay whole ("$400,000", "300k-500k", "3bd2ba"); words split on `- . / _` ("single-family", "austin.tx").
  - Number phrases (`joinNumbers`): "three beds" → 3, "3/2" → 3 bed 2 bath, "2 to 3 bedrooms", "300-400k" / "300 to 400k" / "$300k to $500k" → a range, "half a million" → 500k, "around 500k" → ±10%, "500k or less" → max.
  - Rent: a price with "/month", "a month" or "rent" nearby adds the Rental status.
  - Typos: unit and range words fix with one edit from 4 letters ("bedrms", "undr", "rnet"); a two-word name fixes one short word when the pair then names a place ("sna francisco", "las vegs"), not when the pair is part of a longer name ("texas hill country"). Alias and name words are never corrected ("cincy", "sactown").
  - Cases live in `test/fixtures/geoCanvasFilters.js` (one row per keyword → filter).
  - Token stats count filters by their raw words.
- **Later wins (streaming):**
  - A later place replaces an earlier one ("austin … no, change to san mateo ca"), unless a list joins them ("miami or orlando").
  - A real place said before the final one is still shown, struck through on the bench as its replacement lands (`supersededBy`); "real" means strong on its own, not only from a state named elsewhere.
  - A later filter replaces an earlier one on the same fields ("2b under 500k, wait 3b under 700k"); a later bound replaces a whole range ("300k-500k, actually up to 450k").
  - A change of mind ("I changed my mind", "on second thought", `WANT_CUES.CHANGE_MIND`) resets every preference said before it, so a later place wins again ("austin is better … I changed my mind … round rock tx").
  - A bare amount after a price is a correction of that price ("under 500k, ok make it 600k", "no 400k").
  - A bare "b" is a bath only right after a bed; "300k budget" is a max price; a type word next to a name picks that type ("city san mateo" → the city, not the county).
  - Cases: `CHANGES` in `test/geoCanvas.sentences.test.js`.
- **Want score** (`wantOf` in `extract.ts`, cues `WANT_CUES` in `geoCanvasVocab.js`):
  - Each place / filter chip scores −1 (not wanted), 2 (preferred) or 1 from cues in its clause (split at `, ; . ! ?` and but / though / however).
  - −1: "not / dont like / instead of / rather than / forget …" right before it, "too hot / too expensive …" after it, or a winkNLP negation flag with a close "not" and no other chip in between.
  - 2: "prefer / rather / pick / switch to / actually …" before it, or "instead of / more than / over …" after it.
  - Not-wanted chips are struck; the most wanted places win (they also get +3 / −3 when picking places); between equals the later wins unless a list joins them ("or", "and", "or maybe", "/"). "condo or townhouse" merges into one type filter.
  - Cases: `PREFS` in `test/geoCanvas.sentences.test.js`, run with and without NLP tags.
- **Place guards and nicknames** (`extract.ts`; lists in `geoCanvasVocab.js` `PLACE_GUARDS` and `data/comps/geoAliases.js`):
  - A one-word name that is an everyday word ("hope", "paradise", "liberty") or a small lowercase town (< 50k) needs a cue: a preposition right before it ("in", "near", "to"…) or its state named in the query. Without one it is noise (not shown).
  - A person cue ("my friend Jackson", "Madison likes…") needs the state named. Guards read the raw typed words, not spelling-corrected ones.
  - A lowercase state code counts right after a city of that state ("springfield mo").
  - A type hint ("city san mateo") stays in the same state; "area" is not a type hint.
  - Nicknames (nyc, sf, philly, vegas, dc, "washington dc"…) and St / Ft / Mt short forms resolve to their geo.
  - City codes: "la" or "ny" alone is Los Angeles or New York; after a city of that state it is the state ("new orleans la" → Louisiana).
  - Regions ("bay area", "east bay", "peninsula"…) resolve to their main city until regions are a geo type. Full list: `data/comps/geoAliases.js`.
  - **Config, no code change:** `data/comps/geoAliases.js` holds `GEO_ALIASES` (nicknames and regions → geo path; 130+ entries), `WORD_CODES` (lowercase state codes that are also words) and `NAME_SHORT_FORMS` (saint → st). Travel and midpoint words are `TRAVEL_CUES` in `geoCanvasVocab.js`. Every alias is checked by `test/geoCanvas.useCases.test.js`; a target must be a city or county (a neighborhood scores too low to win).
  - Names with a stop word inside match ("valley of the sun", "the woodlands"); a stop word alone is never a place.
  - Too-broad areas ("norcal", "socal") are no place (`PLAIN_PHRASES`).
  - Cases: `GUARDS` in `test/geoCanvas.sentences.test.js`.
- **Plain-language rules and gaps** (200 use cases): parser rules, travel time → radius, midpoint, POI priority and unsolved cases are in [How people search for property in plain language 200 use cases.md](How%20people%20search%20for%20property%20in%20plain%20language%20200%20use%20cases.md#parser-support). Cases: `test/geoCanvas.useCases.test.js`.
- **Noise gate and learning** (`client/src/components/geoCanvas/learn.ts`, offline, geo only; `hasSignal` is in `helpers/geoCanvas/extract.ts`):
  - The whitelist is the geo index itself, refreshed by every data sync. There is no hand-kept blacklist.
  - `hasSignal`: a run with no resolved place chip stays silent (no bench, graph or bubble).
  - `rememberPick`: a click on a result counts a pick per geo path in localStorage (`geo-canvas:picks`, top 500).
  - `geoPrior` turns picks into a capped boost, min(2, 0.6·log2(1+picks)), added to the mention score in `pickGeoMentions`.
- **Search patterns** (fixture `test/fixtures/geoCanvasSearchPatterns.js`, ~120 common buy / rent / sell / senior queries):
  - Size, lot, year and HOA: "at least 2000 sqft" → `minSqft`, "lot over 1 acre" → `minLot` (acres × 43560 sqft), "built after 2010" → `minYear`, "hoa under 200" → `maxHoa`, "no hoa" → `maxHoa: 0`. `helpers/filter.ts` carries them as `sqft`, `lot`, `year`, `hoa` ranges.
  - Household: counted people size the bedrooms ("3 boys 1 girl, my wife and her parents" → Household of 8 · 5+ beds): 1 room for the couple, 1 for live-in parents, kids 2 per room by gender. It replaces the Family default (3+) and yields to an explicit bed count. Live-in parents or in-laws add the Multigenerational wish; parents alone ("condo for my mom") do not.
  - Rooms: "3 or 4 bedrooms" → 3–4; "more than 2 baths" → 3+ (the range words join the chip, so "more than" is not a refusal).
  - Wishes with no SOA filter yet (`INTENTS[].needs`): Senior / 55+, Single Story, Accessible, Low Maintenance, Sell / Home Value, Find an Agent, Rent to Own, Income Based, Short Term, Near Me, and features (pool, garage, basement, waterfront, gated, golf, pet friendly, laundry, yard). Room for Rent sets the rental status.
  - Negation: "without", "neither … nor" strike; an unwanted wish ("not downtown", "without pool") is struck too. A state stays a place when its only city is unwanted ("texas except houston").
  - Near Me has no location yet (`derive: 'userLocation'`).
  - **"Near" phrases (one matcher):** `PROXIMITY_CUES` in `data/comps/geoCanvasVocab.js` (near / weak / scoped / self / work / employer) is the only cue list. The Near Me words are built from it; `helpers/geoCanvas/proximity.ts` (`proximityHits`) reads every cue once, inside its clause, after the filters (§2) and before places (§3). Kind of target, first match wins: school (`schoolTargetAt`, any case, "high" needs "school") > employer (anchor with `poi.workplace`, the location is asked) > self / work place without employer ("me", "my office": Near Me, location asked) > POI (category, brand or named anchor, no location). A place name stays a place ("near Round Rock").
  - A school hit claims its words, so no place comes from them ("Austin" in "near austin high school"). Negation reuses the want score (`wantOf`), no list of its own: a negated hit is struck or absent and asks for nothing (no POI, no school or location lookup in `runtimePlace.ts`).
  - Guards: `in` / `on` / `at` are cues only before a school, "me" or a work place ("homes on Main St" is not a POI); `around` / `by` take a kind of place, never a bare name or a number ("by price", "around 700k"); "by" plus a travel mode is travel; "close to me and a gym" gives the gym the same cue. Travel phrases keep the `TRAVEL` path. The "Near" dimension chip keeps its four words (`near`, `nearby`, `around`, `close to`).
  - Runtime place (`runtimePlace.ts`): a POI (named or a kind), a school or Near Me with no typed place asks for the user's location. A typed place or state never does, except a kind of place in a whole state. Location unknown: nothing is guessed (source `locate`, reply `needLocation`), except a school whose full name is unique (`pickSchool`): its own city. Located: the workplace site or the full-name school nearest the user, else the user's city.
- **Filter links:** `/property/<geo path>?<query>` from `getQueryStringByFilter` (`helpers/filter.ts`). A combined link drops a min price above the typed max.
- **Search paths** (REQ-20261222-geo-search-paths):

  | Query                   | Order of the POIs              | Links                |
  | ----------------------- | ------------------------------ | -------------------- |
  | Place only              | -                              | place                |
  | POI or school only      | nearest the user               | POI / school only    |
  | Place + POI             | nearest the place center       | place + POI / school |
  | State + a kind of place | nearest the user in that state | else ask for a city  |
  - Place: `/property/<geo path>`. POI or workplace: `/property/search?ne&sw&zoom&poi[]=<id>` (`poiHref`). School: `/property/<st>/<city>/<id>_school` (`schoolHref`). All keep the listing filters. A place link never carries `poi[]`.
  - Distances start at `poiCenter` (`helpers/poiSearch.ts`). A kind of place lists the nearest 10 within 10 mi. A named one ranks researched offices, then the name match, then distance, and lists every site in the best one's city (in a state: all, up to 50). A named POI is searched within 40 km of the typed place.

- **Accessibility:** focusable buttons mirror the chips, the status line is `aria-live`, and `prefers-reduced-motion` turns the animation off.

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
- An exact 5-digit zip decides the state and beats a typed state ("78717 ca" → Texas); the typed state code is then ignored. County FIPS codes are not searchable.
- Prefilled items carry `suggested: true` (card class `.geo-results-item.suggested` on `/geo`).
- `buildGeoIndex` sorts all geos by population once; every derived list (`byType`, `byStateType`, `children`) keeps that order, so prefill never sorts. ~40 ms to build for 71,690 geos; search + prefill ≤ 15 ms.

## GeoCanvas component

`client/src/components/GeoCanvas.vue` (model and event types in `geoCanvasModel.ts`) is the whole geo canvas. It loads and keeps its own data in IndexedDB (`utils/geoCache`, `schoolCache`, `poiCache`, `userLocation`). It never navigates; the host listens:

| Event       | Payload                                                                                                     | When                                       |
| ----------- | ----------------------------------------------------------------------------------------------------------- | ------------------------------------------ |
| `geoHit`    | `{ query, phase, matches, schools }`                                                                        | A query finished (`completed` / `noMatch`) |
| `geoChange` | `{ geo, chip? }`                                                                                            | The detail panel moved to a geo            |
| `nodeClick` | `type`: `link` (`href`, `geo`, `filterId`, `label`), `poi` (`href`, `geo`, `poi`), `school`, `geo`, `bench` | A node or panel link was picked            |

Props: `query` (run on mount), `autofocus` (default `true`), `showResults` (default `true`), `geoPath` (background photo until a query finds a place). The `/geo` page (`pages/GeoCanvas.vue`) opens `link` / `poi` hrefs in a new tab.

## Photo of a geo

`searchGeoImageByGeo` (`helpers/geoImage.ts`) picks the photo of a geo from `data/geo-images.csv`:

- State, top 500 city: their own photo. County: its state's, unless one was added by hand.
- Zip, neighborhood, address, school: the photo of their city.
- No photo: city → county → state → none.

`GeoCanvas` shows the photo behind its stage, faded and slightly blurred (`.geo-canvas-photo.active`), with the credit top left. Place: the first match of the last query, else the host's `geoPath`, else the user's stored city. It loads from `GET /api/geo/image/<geo path>` → `{ src, credit }` (404: no photo, 400: malformed path, cached 1 day).

The files come from `npm run sync:geo-images` ([open-data-sync.md](open-data-sync.md)).
