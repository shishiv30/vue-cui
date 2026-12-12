# Open-data sync (geo, school, POI)

Status: built (REQ-20261212-open-data-sync). Requirement: [REQ](../notes/requirements/REQ-20261212-open-data-sync.md).

Goal: build the local dataset from open sources only. SOA is needed only for a one-time rating backfill.

## 1. Sources

| Data                                         | Source                         | Script / command                                      | Key or VPN                               |
| -------------------------------------------- | ------------------------------ | ----------------------------------------------------- | ---------------------------------------- |
| Geo (state, county, city, zip, neighborhood) | Geoarea (SOA ids)              | `npm run sync:geo`                                    | VPN, `GEOAREA_API_DOMAIN`, `SOA_API_KEY` |
| Geo profile                                  | Geoarea profile                | `npm run sync:profile`                                | VPN                                      |
| School directory (public)                    | NCES CCD (`npm run sync:nces`) | `scripts/nces-download.mjs`, `scripts/nces-build.mjs` | none                                     |
| School directory (private)                   | NCES PSS                       | `scripts/nces-download.mjs`, `scripts/nces-build.mjs` | none                                     |
| School coordinates                           | NCES EDGE geocodes             | `scripts/nces-download.mjs`                           | none                                     |
| School merge                                 | NCES + our CSV                 | `npm run diff:schools`, `npm run merge:schools`       | none                                     |
| School sync                                  | NCES → id map → CSV            | `npm run sync:schools`                                | none                                     |
| School ratings                               | SOA (`--with-soa`)             | `npm run sync:schools -- --with-soa`                  | VPN                                      |
| POI (workplace, category)                    | Overture Maps                  | `npm run poi:sync` (`poi-service/sync.sh`)            | none                                     |
| POI anchor packs                             | local `poi` table              | `npm run sync:poi` (`scripts/sync-poi-anchors.mjs`)   | none                                     |

Note: `npm run sync:nces` runs `scripts/nces-download.mjs`. `npm run build:nces` runs `scripts/nces-build.mjs`.

## 2. Order of steps

```mermaid
flowchart LR
  A[sync:nces download] --> B[build:nces]
  B --> C[diff:schools review]
  B --> D[sync:schools: merge:schools --refresh, then schools:idmap]
  D --> E[data/schools/st.csv]
  G[poi:sync] --> H[sync:poi packs]
```

Geo is one-time: `sync:geo` ids are frozen (decision 2026-12-01). Re-run only with a user decision.

School steps:

1. `npm run sync:nces`: download NCES CCD, PSS, EDGE into `data/nces-raw/`.
2. `npm run build:nces`: build `data/schools-nces/`.
3. `npm run diff:schools` (optional review): compare with current CSV → `data/schools-diff/`.
4. `npm run sync:schools -- --state <ST>` (no `--state` = all states). It runs, in order:
   - `nces-download` (skip with `--skip-download`),
   - `nces-build`,
   - `merge:schools --refresh`: NCES wins name, address, coords; ours keeps grades, level, mode. Writes `data/schools/<st>.csv`. Before-merge copy: `data/schools-snapshot/`.
   - `schools:idmap`: mints `school_id` for new NCES ids; updates `data/schools-idmap/<st>.csv`.
5. Restart the app: packs are cached on first request (see [api/school.md](api/school.md)).

POI steps:

1. `npm run poi:sync [-- <release>]`: Overture → Postgres `poi` table. Default release is set in `poi-service/sync.sh`.
2. `npm run sync:poi`: write `data/poi/<st>.csv`.
3. Restart the app. See [poi-service.md](poi-service.md).

## 3. Cadence

- Geo: once. Frozen.
- Schools: when NCES publishes a new CCD year. Manual.
- POI: when a new Overture release is out. Manual.
- Ratings: SOA backfill only, after a school type appears that has no SOA id yet.

## 4. School id (`schoolId`)

Our id is the SOA id: 7 digits = state FIPS (2) + per-state sequence (5).

| Source                | Shape                                   | Computable from SOA? |
| --------------------- | --------------------------------------- | -------------------- |
| SOA `soa_id`          | 7 digits, e.g. `4807229`                | —                    |
| NCES public `ncessch` | 12 digits (state FIPS + LEAID + school) | no                   |
| NCES private PSS      | 8 chars, e.g. `01322151`, `A0105875`    | no                   |

Rules:

- **Id map** `data/schools-idmap/<st>.csv`, columns `nces_id, school_id, origin, first_seen`. `origin` = `soa` (from SOA) or `minted`. Built once from `data/schools/*.csv`. Rows never change or get reused.
- **Minted id**: NCES-only school → `FIPS(2) + (state max seq + 1)`, 5 digits, assigned in NCES id order (same order as the SOA import).
- **FIPS**: physical state. BIE schools use NCES FIPS 59; they get the real state (SOA FIPS 27 = MN).
- **SOA-only rows** (no `nces_id`, id `soa-<n>`): id = `<n>`, flagged `source=soa-frozen`.
- **District**: `district_id` = NCES LEAID. No conversion.
- **Headroom**: max sequence today is 33,929 (CA) of 99,999.
- **Pure helpers**: `helpers/schoolId.ts` — `toSchoolId`, `toNcesId`, `mintSchoolId`. Test: `test/schoolId.test.js`.

Example: NCES public `ncessch` for an Austin school is mapped to a 7-digit id once. Later syncs read the same id from the map, so `/property/tx/austin/<id>_school` keeps working.

## 5. Reports

| Step          | Output                                                           |
| ------------- | ---------------------------------------------------------------- |
| Geo           | `data/geo-sync-report.json` (committed)                          |
| Schools diff  | `data/schools-diff/`                                             |
| Schools merge | `data/schools-snapshot/` (before-merge copy)                     |
| School id map | `data/schools-idmap/<st>.csv` + closed or removed list on stdout |
| POI           | stdout                                                           |

## 6. Checks

- `npm test`
- `npm run schools:idmap -- --state TX --dry-run`: 0 existing ids change.
- `npm run build:vite`

## Related

- [geo-data.md](geo-data.md) — geo ids and sync.
- [api/school.md](api/school.md) — school sync API and school search.
- [poi-service.md](poi-service.md) — POI service and anchors.
- Skill: `.claude/skills/open-data-sync/SKILL.md`.

## School page fallback

`searchHouse` (`server/routes/api.soa.property.ts`) asks SOA `/baseInfo` first; unknown id (minted) → `getLocalSchool` (`server/routes/api.soa.school.ts`) reads `data/schools/<st>.csv`. No boundary → homes within 5 mi. Log step `school.local`.
