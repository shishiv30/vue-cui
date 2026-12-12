# REQ-20261212-open-data-sync: Open-data sync for geo, school and POI (no SOA in the dataset)

| Field        | Value                                                                                                                                                                                                 |
| ------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Status       | docs-updated                                                                                                                                                                                          |
| Owner (dev)  | application-developer (scripts, id map, mapping); docs-maintainer (skill, docs)                                                                                                                       |
| Requested by | user (plan approved, 2026-12-12)                                                                                                                                                                      |
| Branch / PR  | master (commit aef3502)                                                                                                                                                                               |
| Release      | — (commit aef3502, no tag)                                                                                                                                                                            |
| Related docs | `docs/open-data-sync.md` (new), `docs/api/school.md`, `docs/geo-data.md`, `docs/poi-service.md`, `docs/README.md`, `docs/change-list.md`, `CLAUDE.md`, `.claude/skills/open-data-sync/SKILL.md` (new) |

## Why

- School sync still needs SOA (`soa_id`, rating, review count, private schools). Needs VPN.
- No skill covers geo, school or POI sync. One repeatable open-data path is needed.
- Stable `schoolId` from NCES keeps school and district search working without SOA.

## Scope

- In: sync steps and order for geo, school, POI; school id map; SOA decoupled from the default sync; new skill; docs.
- Out: runtime API change; geo sync re-run (geo data stays frozen, decision 2026-12-01); new rating source (open question).

## Requirements

- [x] R1 Id map `data/schools-idmap/<st>.csv` (`nces_id, school_id, origin, first_seen`), built once from current `data/schools/*.csv`. Rows never change or get reused.
- [x] R2 Mint rule: NCES-only school → `FIPS(2) + (state max seq + 1)`, 5 digits, in NCES id order. FIPS = physical state (BIE FIPS 59 → real state).
- [x] R3 Pure helpers in `helpers/schoolId.ts`: `toSchoolId`, `toNcesId`, `mintSchoolId`. Test `test/schoolId.test.js`.
- [x] R4 New `scripts/schools-idmap.mjs`, `npm run schools:idmap`: mint ids for new `nces_id`s on each NCES sync; report closed or removed schools. Supports `--state` and `--dry-run`.
- [x] R5 `sync-schools.mjs` default path = NCES (`nces-download` → `nces-build` → merge → idmap). SOA only with `--with-soa` (one-time rating backfill). Deviation: merge runs before idmap (plan said idmap before merge). See Deviations.
- [x] R6 `id` column = `school_id` from the map. SOA-only rows (`soa-<n>`) keep id `<n>`, flagged `source=soa-frozen`.
- [x] R7 Skill `.claude/skills/open-data-sync/SKILL.md`; doc `docs/open-data-sync.md`; index and pointers updated.

## Acceptance criteria

- [x] AC1 `npm test` passes, incl. `schoolId` tests: round-trip, BIE FIPS, minted = 7 digits, next seq, no collision. Checked: `npx tsx --test test/schoolId.test.js` → 6 pass, 0 fail.
- [x] AC2 Every row in `data/schools/*.csv` has a 7-digit `id`; ids unique across US. Checked (counts only): 157,684 rows, 0 not 7-digit, 0 duplicate ids.
- [x] AC3 `npm run schools:idmap -- --state TX --dry-run` changes 0 existing ids vs current CSV. Checked: minted 0, mapConflict 0, collisions 0.
- [ ] AC4 `npm run sync:schools -- --state TX` runs without VPN; `id` diff for existing rows = 0 changes. Not run in this review (writes `data/`; needs a run by the developer).
- [x] AC5 `npm run build:vite` passes. Checked: exit 0.
- [x] AC6 `docs/open-data-sync.md` cites only scripts that exist (`ls scripts/`, `package.json`). Checked after fixes; see Changelog.

For human verification (look and feel, interaction):

- [ ] H1 `/property/<st>/<city>/<id>_school` opens for one minted id and one SOA id (user check).

## Result counts (commit aef3502)

| Item                         | Count   |
| ---------------------------- | ------- |
| Rows in `data/schools/`      | 157,684 |
| Ids from SOA (`origin=soa`)  | 142,110 |
| Ids minted (`origin=minted`) | 10,042  |
| SOA-only rows (`soa-frozen`) | 5,532   |
| Id collisions                | 0       |

## Design and decisions

- Id rule and sources: [docs/open-data-sync.md](../../docs/open-data-sync.md).
- Team-config change (skill, CLAUDE.md pointer): [decisions](../decisions.md), entry 2026-12-12.
- Rating source after SOA: [open-questions](../open-questions.md).

## Needs developer input

- [x] → application-developer: confirm R1–R6 file paths and the `--with-soa` flag name before coding; reply in this file.
  - Answered from code (docs-maintainer review, 2026-12-12):
    - Id map: `data/schools-idmap/<st>.csv`, built by `scripts/schools-idmap.mjs` (`npm run schools:idmap`, flags `--state`, `--dry-run`).
    - Pure helpers: `helpers/schoolId.ts` (`toSchoolId`, `toNcesId`, `mintSchoolId`, plus `stateFips`, `formatSchoolId`, `seqOf`). Tests: `test/schoolId.test.js`.
    - Sync flags: `scripts/sync-schools.mjs` takes `--with-soa` (SOA stage before the NCES steps) and `--skip-download` (skip `nces-download`). Default = NCES only.
    - SOA-only rows and fallback: `server/routes/api.soa.school.ts` `getLocalSchool(schoolId, state)` reads `data/schools/<st>.csv`; called from `searchHouse` in `server/routes/api.soa.property.ts` when SOA has no id (log step `school.local`).
    - Confirmed: R1–R6 file paths and the `--with-soa` name are as built.

## Deviations

- Step order: plan had `idmap → merge`. Code runs `nces-download → nces-build → merge:schools --refresh → schools:idmap` (`scripts/sync-schools.mjs`, same order in its header). Docs updated to the code order. No functional impact found: idmap reads the merged `data/schools/*.csv`.
- AC4 not run in this review (see above).

## Changelog

- 2026-12-12: created (docs-maintainer), from approved plan.
- 2026-12-12: commit aef3502 reviewed (docs-maintainer). Result counts added. Needs-input answered from code. Docs aligned to code: step order and `--with-soa` / `--skip-download` flags (`docs/api/school.md` had a stale `--no-soa` flag). Status → docs-updated.
