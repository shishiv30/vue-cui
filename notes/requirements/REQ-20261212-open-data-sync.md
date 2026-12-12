# REQ-20261212-open-data-sync: Open-data sync for geo, school and POI (no SOA in the dataset)

| Field        | Value                                                                                                                                                                                                 |
| ------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Status       | ready                                                                                                                                                                                                 |
| Owner (dev)  | application-developer (scripts, id map, mapping); docs-maintainer (skill, docs)                                                                                                                       |
| Requested by | user (plan approved, 2026-12-12)                                                                                                                                                                      |
| Branch / PR  | master                                                                                                                                                                                                |
| Release      | —                                                                                                                                                                                                     |
| Related docs | `docs/open-data-sync.md` (new), `docs/api/school.md`, `docs/geo-data.md`, `docs/poi-service.md`, `docs/README.md`, `docs/change-list.md`, `CLAUDE.md`, `.claude/skills/open-data-sync/SKILL.md` (new) |

## Why

- School sync still needs SOA (`soa_id`, rating, review count, private schools). Needs VPN.
- No skill covers geo, school or POI sync. One repeatable open-data path is needed.
- Stable `schoolId` from NCES keeps school and district search working without SOA.

## Scope

- In: sync steps and order for geo, school, POI; school id map; SOA decoupled from the default sync; new skill; docs.
- Out: runtime API change; geo sync re-run (geo data stays frozen, decision 2026-12-01); new rating source (open question).

## Requirements

- [ ] R1 Id map `data/schools-idmap/<st>.csv` (`nces_id, school_id, origin, first_seen`), built once from current `data/schools/*.csv`. Rows never change or get reused.
- [ ] R2 Mint rule: NCES-only school → `FIPS(2) + (state max seq + 1)`, 5 digits, in NCES id order. FIPS = physical state (BIE FIPS 59 → real state).
- [ ] R3 Pure helpers in `helpers/schoolId.ts`: `toSchoolId`, `toNcesId`, `mintSchoolId`. Test `test/schoolId.test.js`.
- [ ] R4 New `scripts/schools-idmap.mjs`, `npm run schools:idmap`: mint ids for new `nces_id`s on each NCES sync; report closed or removed schools. Supports `--state` and `--dry-run`.
- [ ] R5 `sync-schools.mjs` default path = NCES (`nces-download` → `nces-build` → idmap → merge). SOA only with `--with-soa` (one-time rating backfill).
- [ ] R6 `id` column = `school_id` from the map. SOA-only rows (`soa-<n>`) keep id `<n>`, flagged `source=soa-frozen`.
- [ ] R7 Skill `.claude/skills/open-data-sync/SKILL.md`; doc `docs/open-data-sync.md`; index and pointers updated.

## Acceptance criteria

- [ ] AC1 `npm test` passes, incl. `schoolId` tests: round-trip, BIE FIPS, minted = 7 digits, next seq, no collision.
- [ ] AC2 Every row in `data/schools/*.csv` has a 7-digit `id`; ids unique across US. Command: a script check in the test run.
- [ ] AC3 `npm run schools:idmap -- --state TX --dry-run` changes 0 existing ids vs current CSV.
- [ ] AC4 `npm run sync:schools -- --state TX` runs without VPN; `id` diff for existing rows = 0 changes.
- [ ] AC5 `npm run build:vite` passes.
- [ ] AC6 `docs/open-data-sync.md` cites only scripts that exist (`ls scripts/`, `package.json`).

For human verification (look and feel, interaction):

- [ ] H1 `/property/<st>/<city>/<id>_school` opens for one minted id and one SOA id (user check).

## Design and decisions

- Id rule and sources: [docs/open-data-sync.md](../../docs/open-data-sync.md).
- Team-config change (skill, CLAUDE.md pointer): [decisions](../decisions.md), entry 2026-12-12.
- Rating source after SOA: [open-questions](../open-questions.md).

## Needs developer input

- [ ] → application-developer: confirm R1–R6 file paths and the `--with-soa` flag name before coding; reply in this file.

## Changelog

- 2026-12-12: created (docs-maintainer), from approved plan.
