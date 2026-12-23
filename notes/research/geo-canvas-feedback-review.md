# Geo canvas feedback review

## 2026-12-15

Logs: 9 records (3 days), 2 bad. No admin labels. AI review (`feedback:review`) not run.

| Record | Verdict | Cause | Fix |
| --- | --- | --- | --- |
| "Elsa England Elementary School" (bad, 12-12) | false report | Same query rated good later (1 good / 1 bad). | None. |
| "find the property close to the Elsa England Elementary School" (bad, 12-16, stuck before a search) | parser bug | `schoolNameWords` kept "find" and "property" as name words, so the school lookup failed and the query stayed idle. | Search filler words added to `NOT_NAME` (`helpers/schoolSearch.ts`); test in `test/schoolSearch.test.js`. |

| "I want to buy a house nearby Elsa England Elementary School" (bad, 12-16) | parser bug | "nearby" kept as a school name word. | Same `NOT_NAME` fix; replay now finds Austin. |
| "find a house close to here" (bad, 12-16) | parser bug | "close to here" not a Near Me phrase. | Added "close / closer / closest to here", "nearby here", "in this area" to `nearMe` (`data/comps/geoCanvasVocab.js`); test in `test/geoCanvas.nearMe.test.js`. |

Script fix: `feedback-to-cases.mjs` dropped votes with no query (`searched: false`). It now replays their raw text.

Replay lookups (done): `helpers/geoCanvas/runtimePlace.ts` (`addRuntimePlace`) is the one place logic for the canvas and `scripts/feedback-replay.mjs` (local `data/schools`, `data/poi`). Replay rows carry `source` (`typed` / `school` / `anchor` / `user` / `none`).
- Bad record now resolves to Austin (school lookup).
- `anchor` / `user` records are skipped in the good replay test: records do not keep the user's location (the two Movoto records replay to the San Mateo HQ).
- Tagged records (browser NLP mood) compare place paths only; the replay runs without NLP, so the stance can differ ("closer to Round rock" was `prefer`).

Open (for a person):
- Keep the user's city (coarse, already in sessionStorage) in feedback records, so `anchor` / `user` cases replay too? Privacy call.

School name extraction (replaces the skip-list fix):
- `schoolNameWords`: the run of words right before a school word (elementary, middle, high, school, academy, ISD…); the skip list is only the fallback.
- `matchSchoolName`: no full-name match → the schools matching the most name words (stray filler no longer hides the school). Used by `filterSchoolsOffline`, `searchSchools` and the replay.
- Parser (`extract.ts` 5b): a capitalized name ending in a level word without "School" ("Elsa England Elementary") is one school chip, not places.
- Open: "Westlake High" alone is not a school query (`parseSchoolQuery` needs "high school"), so it still reads Westlake, OH. Lowercase names ("elsa england elementary") rely on the name lookup, not the parser chip.

## 2026-12-20

Logs: 19 unique queries (9 good, 10 bad). No API key: reviewed by hand (`reviewedBy: claude`).

| Verdict | Count | Records |
| --- | --- | --- |
| fixed (parser-bug, now right) | 6 | Elsa England x2, apple office, rent house near hospital, new build after 2025, close to here (near me) |
| open (parser-bug) | 1 | "show rent room house closer to hospitial in austin tx": loses FOR_RENT → sonnet fix round |
| false report | 1 | "house in round rock, no change to appartment": output right |
| unclear (person) | 2 | "Elsa Elementary School" (partial name → AL town); "closer to lower office" (Lowe's?) |

Later the same day: "closer to lower office" answered by the user (Lower is a workplace) and fixed; the FOR_RENT row was fixed too (rounds feedback-1, feedback-2). Still unclear: "Elsa Elementary School".

Test fixes: feedback cases and the eval compared the full runtime output (school, POI, anchor places) to a parser-only run. The case test now replays the full path (`scripts/feedback-replay.mjs`); the eval skips feedback places, and "prefer" stances (display only). Anchor places follow the user's location, which records do not keep, so they are not asserted.

New: `npm run feedback:open` lists the unsolved bad reports for the AI fix loop (`geo-vocab-evolve`).

## 2026-12-22

1 open report: "Is there a house closer to Austin?" → parser-bug, fixed (round feedback-4). 0 unclear.
