---
name: geo-vocab-evolve
description: Evolve the geo canvas parser (data/comps/geoCanvasVocab.js + helpers/geoCanvas/extract.ts) from the corrected feedback dataset and new real search phrases, in rounds of cases → fix → verify → log, so the next release understands more queries. Use when asked to train, evolve or improve geoCanvasVocab / extractQuery, or after geo-feedback-review.
---

# Geo vocab evolve

The parser learns by rules, not weights: every fix is a vocab word, a cue table entry, or the smallest extract.ts change. Test cases are the training set and never shrink.

## Inputs

- Open bad reports: `npm run feedback:open` → `test/fixtures/geo-canvas-feedback.open.json`.
- Promoted feedback cases: `test/fixtures/geo-canvas-feedback.cases.json` (from `geo-feedback-review`).
- Round log: `notes/geo-canvas-vocab-rounds.md` (read open issues first).
- Phrase bank: `notes/research/geo-canvas-search-phrases.md`.

## Fix open reports (the short loop)

The usual run after users vote bad. Keeps the parser improving from real reports.

1. `npm run feedback:open` → `test/fixtures/geo-canvas-feedback.open.json`. Only `open` rows; `unclear` rows go to a person.
2. Hand the open rows to one **Grok 4.7 low** subagent (`application-developer`) with this skill. Per row it:
   - writes the expected output in a new case in `test/geoCanvas.vocab.cases.test.js` (`round: 'feedback'`) and sees it fail;
   - makes the smallest vocab / cue / extract.ts fix (step 4 rules below);
   - adds 1–2 nearby variants of the phrase as cases, so the fix is not one-off.
   - A row it cannot fix without a product decision: leave it, say why.
3. Verify: step 6 below, plus `npm run eval:geo -- --compare` (no drop).
4. Close (required after every fix): set `approved: true` + `expected` for each fixed row in `reviewed.json`, then `npm run feedback:promote`: it adds the case and marks the bad report solved in `labels.jsonl` (the console shows it). Rerun `npm run feedback:open`: fixed rows are gone.

## Paraphrase mining (more phrasings from few reports)

Too few reports to train a model, so multiply them. Rules stay the engine; tests grow.

1. **Seeds**: rows of `geo-canvas-feedback.good.json` and `bad.json` (use the fixed output as truth), plus one seed per vocab intent label in `data/comps/geoCanvasVocab.js`.
2. **Generate** (one **Grok 4.7 low** subagent): ~15 rephrasings per seed: word order, typos, slang, filler, number styles ("3 bd", "three bedrooms"), other US places. Append to `test/fixtures/geoParaphrases.json` as `{ q, seed, expect: { places, filter, dims, metrics } }`; dedupe by query. Only filter fields from `helpers/filter.ts`. No personal data. Write `expect` from meaning, never from what the parser gives.
3. **Check**: `npm run paraphrase:check` sets `status` pass / fail. Failing rows join `npm run feedback:open` (capped per run).
4. **Fix**: the short loop above. A wrong expectation → set `status: 'bad-expect'`, never bend the parser to it.
5. Rerun `npm run paraphrase:check`: fixed rows turn `pass` and are then asserted by `test/geoCanvas.paraphrase.test.js` and scored by the eval.

## One round (roles per team charter §0)

1. **SEO** (Grok 4.7 medium, web search): ~12 real phrases for the round theme → phrase bank. No personal data.
2. **Cases** (Grok 4.7 medium): add ~10 cases to `test/geoCanvas.vocab.cases.test.js` with `round: N`; failing feedback cases count too. Use only filter fields from `helpers/filter.ts`; else assert `dims` / `metrics`.
3. **Baseline**: `npx tsx --test test/geoCanvas.vocab.cases.test.js test/geoCanvas.feedback.cases.test.js`.
4. **Fix** (Grok 4.7 low): vocab words → cue tables (`PRICE_CUES`, `NUMBER_CUES`, `RANGE_WORDS`, `STOP_WORDS`, `PLACE_GUARDS`, `PLAIN_PHRASES`, `TRAVEL_CUES`; place nicknames and regions → `GEO_ALIASES`, `WORD_CODES`, `NAME_SHORT_FORMS` in `data/comps/geoAliases.js`, target a city or county) → smallest extract.ts change. Conversion rules are config. Never edit an expectation to pass; report impossible ones and let Grok 4.7 medium decide.
5. **Score**: `npm run eval:geo -- --compare` (before and after). Get the failures with `npm run eval:geo -- --tune-failures` (tune only: holdout is never listed). Fix only those; never look at or tune on holdout cases. Intended gain: `npm run eval:geo -- --write-baseline`.
6. **Verify** (Composer 2.5): all `test/geoCanvas*.test.js`, `npm test`, `npm run lint`, `npm run build:vite`.
7. **Log**: round entry in the round log (cases, before/after, changes, open issues, next theme).

Batch several rounds per pass when the user asks for no stops; log each round anyway.

## Release gate

- Every case in vocab + feedback suites passes; no older geo test regresses.
- Note the engine change in the round log; the feedback `engine.extract` (git sha) ties new ratings to the version.
- No commit unless the user asks.
