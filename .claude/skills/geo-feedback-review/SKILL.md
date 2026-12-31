---
name: geo-feedback-review
description: Review geo canvas user feedback logs — load good/bad ratings and admin labels, replay them on the current parser, decide per bad record if it is a false report or a parser bug, write the expected output, and promote approved records to test cases. Use when asked to review feedback, analyze the feedback log, clean the dataset, or before a geo-vocab-evolve run.
---

# Geo feedback review

Input: `logs/geo-canvas-feedback/*.jsonl` (records) and `labels.jsonl` (admin flips; admin wins).
Output: `test/fixtures/geo-canvas-feedback.cases.json` (approved cases) and a review note.

## Steps

1. `npm run feedback:cases`: dedupe by query, apply admin labels → `good.json` / `bad.json`.
2. `npm run feedback:replay`: run each query on the current `extractQuery`. `changed` = the parser already behaves differently; re-judge those against the new output.
3. `npm run feedback:review` (the script still reads `ANTHROPIC_API_KEY`; that key name is stale. Batch, cheap model. Without a key, judge the bad records yourself and write the same `reviewed.json` shape with `reviewedBy`): writes `reviewed.json` with `verdict`, `expected`, `reason`, `confidence`, `cause`.
4. Check each bad record yourself with the rules below. Fix the verdict where the script is wrong.
5. `npm run feedback:promote`: good + approved `parser-bug` records → test cases.
6. `npm run feedback:open`: the unsolved bad list → `geo-canvas-feedback.open.json` (`open` for the AI fix, `unclear` for a person).
7. Write a short summary to `notes/research/geo-canvas-feedback-review.md`: counts per verdict, top causes, the `unclear` list for a person.

## False report or parser bug

Likely **false report** (user said bad, output is right) when any holds:
- the same query (normalized) was rated good more often than bad;
- the output equals the expectation of an existing test case;
- an admin flipped it to good;
- the output matches the query literally and the user likely wanted something we have no filter for (pending, price reduced, crime) — record as `cause: no-field`, not a bug.

Likely **parser bug** when: a word in the query has a known vocab meaning that is missing from the output; a place is wrong or missing; a number landed in the wrong field; translation lost meaning.

`unclear` when the query is ambiguous or the intent needs a product decision. Never guess: list it for a person.

## Rules

- Records are scrubbed; never add personal data back. Never paste queries into outside services other than the review script.
- Never edit original log lines; corrections live in `labels.jsonl` and fixtures.
- Spot-check about 10% of high-confidence `parser-bug` verdicts before promoting.
- Promoted cases join the `npm run eval:geo` score (tune / holdout split by query hash). Never use holdout cases to tune the parser.
- Next step: `geo-vocab-evolve`.
