# REQ-20261219-poi-enrich: POI / workplace / school enrichment (long-term)

| Field        | Value                                                                     |
| ------------ | ------------------------------------------------------------------------- |
| Status       | in progress (long-term, rounds logged below)                              |
| Owner (dev)  | application-developer                                                     |
| Requested by | user                                                                      |
| Branch / PR  | `master`                                                                  |
| Related docs | `docs/open-data-sync.md` §7, `.claude/skills/poi-enrich/SKILL.md`          |

## Why

Base rows have name, category and coords only. Users type aliases ("ABIA", "UT", "Dell HQ"). Goal: the best POI, workplace and school data: aliases + attributes for every row, with sources.

## Decisions

- Sidecar CSVs keyed by base id; base sync untouched.
- Skill + script, run on demand; haiku subagents do web research; script validates and merges.
- Pilot: TX (curated employers, anchors, top schools by enrollment).

## Requirements

- [x] R1 Schema `helpers/enrichSchema.ts` (columns, attr whitelist, merge, clean).
- [x] R2 `scripts/enrich.mjs` (`npm run enrich`): `--plan`, `--merge`, `--report`.
- [x] R3 Packs add `aka` (POI format 2, school format 3); server rows load `aka`.
- [x] R4 Search: exact alias = exact name (`findAnchors`); school name match includes `aka`.
- [x] R5 Tests `test/enrich.merge.test.js`.
- [x] R6 Skill `poi-enrich`; pointer in `open-data-sync`.
- [x] R7 Open-source pull without tokens: Wikidata SPARQL by map box, one class per request (`--pull-open`, `helpers/enrichOpen.ts`). OSM tags: not yet.
- [ ] R8 TX pilot ≥80% coverage; then next states.
- [ ] R9 Show attrs (website, programs, mascot) on detail pages.

## Human checks

- `/geo`: "homes near ABIA", "near UT Austin", an alias from the TX sidecar.

## Changelog

- 2026-12-19: created; R1–R6 built (application-developer)
- 2026-12-19: round 1 TX (6 haiku batches): employer 40/40, school 50, poi 19 (31 of 50 sampled anchors unfound: junk or mislabeled category); rule: alias equal to the name's lead dropped (T-Mobile branch case) (application-developer)
- 2026-12-20: R7 built; TX Wikidata pull: schools +862, POI +773, no tokens. Rules: 3-letter code alias only as current IATA code (Mueller kept "AUS" in Wikidata); one-word alias must not match a multi-word sub-unit (UTRGV Graduate College); alias ranks below an exact name. Plan skips junk anchor names (person, firm, gate, dean). (application-developer)
- 2026-12-20: Wikidata pull, all states: employer 40/288 (13.9%, aka 29); school 16187/155311 (10.4%, aka 5702); poi 9840/144725 (6.8%, aka 5427). Fixes: box = 1st..99th percentile of rows (stray coords made boxes huge, queries timed out); timeout → 4 quarter boxes; fetch errors caught. AS, VI: no result (skipped). (application-developer)
- 2026-12-21: all states rebuilt with a stricter matcher. The 2026-12-20 pull had wrong aliases in its 0.65-confidence rows (hospital <- airport, campus building <- university, middle <- high school). Now: same kind of place (`OPEN_CLASSES[].category`) and same name except filler words (`sameName`). Coverage: school 12637/155311 (aka 2528), poi 8323/144725 (aka 4268), employer 40/288. `--cached` rematches the saved answers without new requests. (application-developer)
- 2026-12-21: workplace round, all states: 248 rows outside TX, 136 with aliases (6 haiku batches by company, 1 recheck of 38 risky rows, 1 second look at 67 plants). 46 aliases refused (generic, another place, dead company name, no evidence, old HQ). TX rows cleaned: no bare city, no company name on a plain office, no company Q-id. Open: `curated:nvidia:1` is dropped by the duplicate filter in `sync-poi-anchors.mjs` (it also removes curated rows); several curated HQ addresses look outdated, user to approve. (application-developer)
- 2026-12-21: 7 curated addresses fixed after a source check (Visa, UnitedHealth, Wells Fargo, Humana, Amazon Doppler, ESPN, Microsoft Silicon Valley). HQ address = the cover of the latest SEC filing where there is one. HQ city lives in `data/comps/poiCategories.js` too: change both. (application-developer)
