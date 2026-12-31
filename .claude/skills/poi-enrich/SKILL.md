---
name: poi-enrich
description: Run the long-term enrichment job for POI, workplace (employer) and school rows — plan batches, research aliases and attributes with Grok 4.7 medium subagents on the web, merge into sidecar CSVs, report coverage. Use when asked to enrich, add aliases or attributes, review POI / workplace / school info, or continue the enrichment project.
---

# POI / workplace / school enrichment

Requirement: [REQ-20261219-poi-enrich](../../../notes/requirements/REQ-20261219-poi-enrich.md). Doc: [docs/open-data-sync.md](../../../docs/open-data-sync.md) §7.

## Data

- Sidecars only: `data/poi-enrich/<st>.csv` (employer + poi), `data/schools-enrich/<st>.csv`.
- Columns: `id,aka,attrs,sources,confidence,reviewed_at,status`. Schema + allowed attrs: `helpers/enrichSchema.ts` (one source of truth).
- Never edit base rows (`data/poi`, `data/schools`, `data/poi-curated`). Never invent ids.
- Packs and search read `aka` (POI pack format 2, school pack format 3).

## Loop (one round)

1. `npm run enrich -- --report --state <ST>` — see coverage.
   After any merge: `npm run enrich -- --check [--since HEAD]` — rule-checks only changed rows vs git, prints issue counts + 3 samples. Never read the CSVs to verify.
2. `npm run enrich -- --plan --state <ST> --kind employer|poi|school --limit 100 --batch 25` — writes `queue/*.json` (gitignored). Priority: curated employers, then anchors (airport, hospital, university, mall, stadium, base), schools by enrollment.
3. Free first: `npm run enrich -- --pull-open --state <ST> --kind poi|school` (Wikidata, no tokens; rerun if a class times out, merge is additive). After a matcher change use `--cached` (saved answers, no requests); merge never removes, so restore or delete the sidecars first. Spot-check the 0.65-confidence rows every time. Then `--plan` again: matched rows drop out.
4. One **Grok 4.7 medium** subagent per batch, in background, in parallel (charter §0: research). Prompt: read the batch, web research (Wikidata, Wikipedia, official site, OSM ≤1 req/s), write `<batch>.result.json` only: `[{id, aka[], attrs{}, sources[], confidence, status?}]`. Junk row → `status: "rejected"` + `attrs.note`.
5. `npm run enrich -- --merge <batch>.result.json --state <ST> --kind <kind>` per result. Skipped ids = no source or unknown id; check them.
6. Spot check: one Composer 2.5 subagent re-verifies ~10% of merged rows (data work); wrong → re-merge with `status: "rejected"`.
7. `npm test`, `npm run build:vite`. Log the round in the REQ changelog (rows, coverage %).

## Workplace batches

- Group rows by company: company facts are looked up once for all its sites.
- Alias = a name of that site. Refuse: a bare city or street, a generic word ("Square"), a company name on a plain office, another place's name, a name no one uses now, "<Company> HQ" on a former HQ.
- Recheck closed / moved / HQ claims with a second agent. Outdated curated addresses go to the user, not into the sidecar.

## Rules

- Sources required per row (URL actually read). No guessed aliases.
- No personal data (no people names, contacts). No keys.
- Respect rate limits; generic user agent.
- New attr key → add to `ENRICH_ATTRS` first (one place).
