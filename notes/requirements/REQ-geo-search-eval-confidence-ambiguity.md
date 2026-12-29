# REQ-geo-search-eval-confidence-ambiguity: Geo search eval, chip confidence, ambiguity

| Field        | Value                                                                                                                         |
| ------------ | ----------------------------------------------------------------------------------------------------------------------------- |
| Status       | built (human check pending)                                                                                                   |
| Owner (dev)  | application-developer (steps 1, 2 parser, 3); component-developer (step 2 UI only)                                            |
| Requested by | user (via docs-maintainer)                                                                                                    |
| Branch / PR  |                                                                                                                               |
| Release      |                                                                                                                               |
| Related docs | `docs/geo-canvas-feedback.md`, `docs/change-list.md`, `.claude/skills/geo-feedback-review`, `.claude/skills/geo-vocab-evolve` |

## Why

Geo search tests are pass/fail per case. We have no score, no latency numbers and no confidence per chip. "Austin" can be a city, a neighborhood or another state, and we pick one without saying so. This change adds a score, chip confidence and ambiguity handling. Source: former geo search plan doc (merged here, deleted).

## Scope

- In:
  - Step 1: eval dataset and score script, baseline file.
  - Step 2: chip `source` and `level`; conflict `why` on chips.
  - Step 3: ambiguity resolution for close candidates.
- Out:
  - AST / light tree. Only if eval data says so (see R7).
  - Incremental parsing. Only if eval data says so (see R8).
  - LLM fallback (decided No).
  - Open-ended chat.
  - Python NLP or a local ML model.

## Current state (from code)

- Parser: `helpers/geoCanvas/extract.ts`. Rules, dictionary, Fuse.js fuzzy match.
- `Chip.corrected` (bool) exists in `extract.ts`. `runtimePlace.ts` sets `corrected: false`.
- Tests: `test/geoCanvas.*.test.js`. Report: `npm run test:geo-report`.
- Parser runs in `client/src/components/GeoCanvas.vue` and `client/src/components/geoCanvas/scene.ts`.
- Feedback loop: `geo-feedback-review` → `geo-vocab-evolve`.

## Requirements

### Step 1: eval dataset and score

- [ ] R1 Eval case format reuses the existing `Parsed` / chip shape. Reuse the feedback case files. No second contract.
- [ ] R2 One script runs all cases and prints: exact-match accuracy, precision and recall per field, false-positive rate, ambiguity rate, parse latency p50 and p95.
- [ ] R3 Place metric: score places on their own as right, wrong or missed. Per-field numbers alone are not enough.
- [ ] R4 Each run saves to a file. A baseline score file is committed.
- [ ] R5 Holdout set: some cases are never seen by `geo-vocab-evolve`. Scores on holdout are reported separately.
- [ ] R6 Script lives in `helpers/` and `scripts/`. One command, e.g. `npm run` script name to be set by owner.
- [ ] R7 AST-like tree: research only. Mark failing cases by scope type (negation, compare, clause). Build a light tree (`clauses[]`, `scope` per chip) only if most failures are scope problems. Otherwise skip and record the decision in `notes/decisions.md`.
- [ ] R8 Incremental parsing: measure p50 and p95 on server and browser, and the NLP worker. Build nothing if p95 is far below the debounce time. If p95 is high, try a cache (same query text or same clause text) first. No true incremental parser unless data says so.

### Step 2: chip confidence and conflict `why`

- [ ] R9 Each chip has `source`: `regex` | `alias` | `fuzzy` | `pos`.
- [ ] R10 Each chip has `level`: `exact` | `fuzzy` | `guessed`. Words first; numbers only if needed.
- [ ] R11 `level` replaces `Chip.corrected`. Remove `corrected`, or derive it from `level`. Do not keep both.
- [ ] R12 Each conflict-resolved chip carries a short `why`, e.g. `superseded:later-mention`, `lost:longer-phrase`.
- [ ] R13 Conflict types are listed and each has a named rule with a priority: overlapping spans, same place twice, "not X", change of mind, contrast, compare, typo vs real word.
- [ ] R14 Conflict case set in the eval dataset: one case per conflict type.
- [ ] R15 No new engine. Keep code simple (charter §1).
- [ ] R16 UI shows `fuzzy` chips differently. Eval counts `guessed` chips.

### Step 3: ambiguity resolution

- [ ] R17 When the top two candidates score close, return both. Do not guess.
- [ ] R18 The "close" threshold is defined and tuned from eval data.
- [ ] R19 Signal order: user location, previous search, geo alias, population or listing count.
- [ ] R20 The caller (Pinia store or server) passes "previous search". The parser stays pure.
- [ ] R21 UI shows a short choice, e.g. "Austin, TX" or "Austin, MN".
- [ ] R22 Ambiguity rate is in the eval report.

## Acceptance criteria

- [ ] AC1 `npm run test:geo-report` passes with no failing cases.
- [ ] AC2 The score script runs with one command and writes a score file (R2, R4).
- [ ] AC3 The baseline score file is committed, and the script fails only when a score drops by more than the set margin (review note 2).
- [ ] AC4 Eval report includes place right / wrong / missed counts (R3).
- [ ] AC5 Holdout cases are excluded from the `geo-vocab-evolve` input, and the holdout score is reported (R5).
- [ ] AC6 Every chip from `extract.ts` has `source` and `level`. `grep -n "corrected" helpers/geoCanvas` returns no chip field (R9, R10, R11).
- [ ] AC7 Each conflict type in R13 has a test case in the eval dataset (R14).
- [ ] AC8 A close-candidate query returns both candidates, with no guessed single pick (R17).
- [ ] AC9 Ambiguity rate appears in the eval report (R22).
- [ ] AC10 `npm run build:vite` passes. `npm run build:lib` passes if `client/src/lib` or components change.
- [ ] AC11 `notes/decisions.md` has an entry for the AST decision and the incremental-parsing decision, each based on eval numbers (R7, R8).
- [ ] AC12 Latency p50 and p95 are in the eval report (R2).

For human verification (look and feel, interaction):

- [ ] H1 Fuzzy chips look different from exact chips in both themes.
- [ ] H2 Ambiguity choice is short and easy to read on mobile and desktop.

## Design and decisions

- Owner split: `application-developer` owns the eval script and parser (review note 7). `component-developer` owns the chip UI and ambiguity choice UI.
- Metrics are proposed; group asked if more are needed (plan question 2, open).
- Review notes from the plan are kept as R1, R2, R3, R4, R5, R6, R11, R18 and AC3.
- Step order: eval → confidence and conflict `why` → ambiguity → AST / incremental only if data says so.

## Needs developer input

- [ ] → application-developer: confirm the feedback case file format, so R1 reuses it without change.
- [ ] → application-developer: should the parser contract go in `docs/geo-canvas-feedback.md` or a new doc? Decide.
- [ ] → application-developer: is `Chip.corrected` read outside `helpers/geoCanvas`? Give the file list for R11.
- [ ] → application-developer: what sets "previous search" today (Pinia store or server)? Needed for R20.
- [ ] → component-developer: where does the chip UI read `corrected` today? Needed for R16.

## AMBIGUITY_GAP sweep (eval, 458 cases)

`AMBIGUITY_GAP` (geoQuery.ts, log10 population scale) = 1.0 (about 10x). Ambiguous cases of the eval set at each value:

| Gap | Ambiguous cases | Note                                               |
| --- | --------------- | -------------------------------------------------- |
| 0.2 | 0               | never asks                                         |
| 0.5 | 1               |                                                    |
| 0.7 | 3               |                                                    |
| 1.0 | 13 (3.6%)       | chosen: Columbus, Fremont, Orange County, Stanford |
| 1.5 | 39 (11%)        | asks for "Plano", a clear winner: too noisy        |

## Changelog

- 2026-12-18: created (docs-maintainer) from former geo search plan doc. Plan doc deleted after merge.
- 2026-12-18: steps 2 and 3 built (chip source / level / why, close-candidate choices, eval metrics). AST and incremental decisions in `notes/decisions.md`.
