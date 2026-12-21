---
name: open-data-sync
description: Run and check the open-data sync for geo, school and POI (NCES, Overture, Geoarea one-time), including the school id map and SOA-free school sync. Use when asked to sync schools, NCES, POI, Overture, school ids, or to refresh local open data.
---

# Open-data sync

Full reference: [docs/open-data-sync.md](../../../docs/open-data-sync.md). Requirement: [REQ-20261212-open-data-sync](../../../notes/requirements/REQ-20261212-open-data-sync.md).

## Rules

- Geo is one-time and frozen (decision 2026-12-01). Do not re-run `sync:geo` without the user's OK.
- School default sync uses NCES only. SOA runs only with `--with-soa` and needs VPN.
- Never change an existing `school_id`. The id map rows are frozen.
- No keys or hosts in repo. Keys stay in `.env.local`.

## Steps

### Schools (NCES)

1. `npm run sync:nces`: download NCES raw into `data/nces-raw/`.
2. `npm run build:nces`: build `data/schools-nces/`.
3. `npm run diff:schools`: review `data/schools-diff/` (optional).
4. `npm run sync:schools -- --state <ST>` (`scripts/sync-schools.mjs`): runs `nces-download` (skip with `--skip-download`), `nces-build`, `merge:schools --refresh` (NCES wins name, address, coords; ours keeps grades, level, mode; writes `data/schools/<st>.csv`), then `schools:idmap` (mints ids for new NCES ids).
5. Check: `npm run schools:idmap -- --state <ST> --dry-run` → `minted: 0`, `mapConflict: 0`. Existing ids must not change.
6. Restart the app (packs are cached on first request).

### Schools (SOA ratings, one-time)

- `npm run sync:schools -- --state <ST> --with-soa` (VPN). Only when the user asks for rating backfill.

### POI

1. `npm run poi:sync [-- <release>]`: Overture → Postgres.
2. `npm run sync:poi`: writes `data/poi/<st>.csv`.
3. Restart the app.

### Enrichment (aliases, attributes)

- Separate loop: the `poi-enrich` skill (`npm run enrich`). Sidecars survive every sync above.

## Checks

- Every row in `data/schools/*.csv` has a 7-digit `id`; ids unique.
- `npm test` (schoolId tests once `helpers/schoolId.ts` exists).
- `npm run build:vite`.
- Mention in the report: changed files in `data/`, and the report files listed in the doc (section 5).

## Report

Short, keywords only (charter §12): rows added, ids minted, ids changed (must be 0), closed or removed schools, next step.

## Do not

- Do not commit `.env*` or keys.
- Do not edit `data/schools-idmap/` by hand.
