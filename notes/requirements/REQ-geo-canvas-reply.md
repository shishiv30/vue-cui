# REQ-geo-canvas-reply: Human-style reply message for geo search

| Field        | Value                                                                                                     |
| ------------ | --------------------------------------------------------------------------------------------------------- |
| Status       | draft                                                                                                     |
| Owner (dev)  | application-developer (helper, templates, tests, wiring); component-developer (reply UI, offline UI, CSS) |
| Requested by | user (via docs-maintainer)                                                                                |
| Branch / PR  |                                                                                                           |
| Release      |                                                                                                           |
| Related docs | `docs/geo-canvas-feedback.md`, `docs/change-list.md`                                                      |

## Why

Today a search shows chips, links and a hidden live line (`STATUS[phase] + liveText` in `client/src/components/GeoCanvas.vue`). The user cannot see what the search understood, or why. The user wants a short reply that reads like a person wrote it. It says what we understood and why, covers every case, gives friendly words on errors, and warns when offline ("links may not work yet").

## Scope

- In:
  - Pure helper `helpers/geoCanvas/reply.ts`: `buildReply(parsed, outcome) → { tone, sentences[] }`.
  - Templates in `data/comps/geoReplyTemplates.js`, 2–3 wordings per case, picked by a hash of the query (stable in tests).
  - Visible reply line `<p class="geo-canvas-reply" aria-live="polite">` in `GeoCanvas.vue`. It replaces the hidden live text.
  - Tone modifier classes `.info` / `.warn` / `.error` in `client/src/pages/GeoCanvas.scss`.
  - Offline detection: `navigator.onLine` plus `online` / `offline` events. A failed fetch also counts as offline.
  - English only.
- Out:
  - LLM or free-form text generation. Templates only.
  - Chat or open-ended answers.
  - Changes to the parser rules (`extract.ts`), except reading its existing output.
  - New chip UI (covered by REQ-geo-search-eval-confidence-ambiguity).

## Current state (from code)

- Hidden live text: `STATUS[phase] + liveText` in `client/src/components/GeoCanvas.vue`.
- Chip fields used by reply: `level`, `why`, `choices` (from `helpers/geoCanvas/extract.ts`).
- Filter labels: `filterLinks.buildFilterLinks` (`helpers/geoCanvas/filterLinks.ts`).
- Price format: `formatShortNumber`. Place label: `geoLabel`.

## Requirements

- [ ] R1 `buildReply` is pure (no DOM), so it is SSR-safe.
- [ ] R2 Reply has at most 3 sentences: opener (what we understood), reason (why), next step (choice, widen, offline note).
- [ ] R3 Reason is an optional second sentence. It is used for the reason cases below only.
- [ ] R4 Templates live in `data/comps/geoReplyTemplates.js`, keyed by case. Slots: `{place}`, `{price}`, `{beds}`, `{orig}`, `{alt}`, `{count}`.
- [ ] R5 Lists read naturally: "Austin, Round Rock and Cedar Park".
- [ ] R6 Each case has 2–3 wordings. Wording is picked by a hash of the query.
- [ ] R7 Reuse existing utilities (chip `level` / `why` / `choices`, `buildFilterLinks`, `formatShortNumber`, `geoLabel`). No parallel logic.
- [ ] R8 Tone sets one class: `.info`, `.warn` or `.error`. Colors come from tokens only.
- [ ] R9 Offline: when offline, the reply adds the offline sentence. A failed fetch also sets offline.
- [ ] R10 Errors use friendly words. No raw error text reaches the user.
- [ ] R11 Reply and tests run on the eval set. Coverage line added to the eval report (cases hit / total).

## Case list (acceptance criteria)

34 cases. Each case needs one wording set and at least one query that hits it.

### Understood (15)

- [ ] AC1 One place: "homes in austin" → opener names Austin.
- [ ] AC2 Place + filters: "austin under 500k 3 beds" → opener names place and filters.
- [ ] AC3 Several places: "austin, round rock and cedar park" → list reads with "and".
- [ ] AC4 Compare A vs B: "austin vs dallas" → reply names both.
- [ ] AC5 Excluded place: "not dallas" → reply says Dallas is excluded.
- [ ] AC6 Change of mind: "austin, no wait dallas" → reply names the final place.
- [ ] AC7 Near POI: "near ut austin" → reply names the POI as the anchor.
- [ ] AC8 Near school: "near lincoln high" → reply names the school as the anchor.
- [ ] AC9 Travel time / within X: "within 20 min of downtown" → reply names the time and anchor.
- [ ] AC10 Halfway between: "halfway between austin and dallas" → reply names both ends.
- [ ] AC11 Near me: "near me" → reply says we use the user location.
- [ ] AC12 Filters with no place: "under 400k" → reply says we use the previous place.
- [ ] AC13 Rent vs buy: "rent in austin" → reply names rent listings.
- [ ] AC14 School query: "best schools in austin" → reply names school search.
- [ ] AC15 Listing type only: "condos" → reply names the type, no place.

### Reasons (5, second sentence)

- [ ] AC16 Fuzzy fix: "austn" → reply says "I read 'austn' as Austin".
- [ ] AC17 Guessed place → reply says the place was a guess.
- [ ] AC18 Ambiguity choice: "columbus" → reply asks "Columbus: Ohio or Georgia?".
- [ ] AC19 Superseded filter: "under 400k ... under 300k" → reply says the later filter was used.
- [ ] AC20 Ignored word → reply names the word that was ignored.

### Results (3)

- [ ] AC21 Found N: count > 0 → reply gives `{count}`.
- [ ] AC22 None found: count = 0 → reply suggests widening (filters or area).
- [ ] AC23 Few found: count is low → reply suggests widening.

### Errors and exceptions (9)

- [ ] AC24 Empty input → friendly prompt to type a place.
- [ ] AC25 Understood nothing: "asdfgh" → friendly "could not find a place" with a hint.
- [ ] AC26 Out of scope (chat, e.g. "what is the weather") → friendly "I only search homes".
- [ ] AC27 Unknown place → friendly "could not find {place}" and a next step.
- [ ] AC28 Conflicting filters (min > max) → friendly note, no silent swap.
- [ ] AC29 Location denied → friendly note; search still works by place name.
- [ ] AC30 Geo data still loading → friendly "still loading, try again".
- [ ] AC31 Network or profile failed → friendly "could not reach search, try again".
- [ ] AC32 Translation failed → friendly fallback to the original text.

### Offline (2, appended)

- [ ] AC33 Offline with cached data → offline sentence: "You are offline, the provided links may not work yet."
- [ ] AC34 Offline with no cached data → offline sentence and no results promise.

## Acceptance criteria (checks)

- [ ] AC-T1 `npm test` passes. `test/geoCanvas.reply.test.js` covers AC1–AC34: each case key has at least one query whose reply matches it.
- [ ] AC-T2 Every template renders with no leftover `{slot}`.
- [ ] AC-T3 Every eval case produces 1–3 sentences, and no sentence is empty.
- [ ] AC-T4 `npm run eval:geo -- --compare` prints a reply-coverage line (cases hit / total).
- [ ] AC-T5 `grep -n "liveText" client/src/components/GeoCanvas.vue` returns no hidden live text used for the reply.
- [ ] AC-T6 `npm run lint` passes.
- [ ] AC-T7 `npm run build:vite` passes. `npm run build:lib` passes if components or `client/src/lib` change.
- [ ] AC-T8 Template count is recorded in the requirement changelog when built.

For human verification (look and feel, interaction):

- [ ] H1 Reply wording and tone read naturally on mobile and desktop.
- [ ] H2 Offline toggle in DevTools shows the warning.
- [ ] H3 Queries "homes in columbus", "austn under 500k", "not dallas", a blank submit, and gibberish read well.

## Design and decisions

- Estimate: 34 cases × 2–3 wordings ≈ 68–102 templates (plan said ~32 cases, ≈80 templates; the case list has 34).
- Composer: at most 3 sentences. Opener, then reason, then next step.
- Offline: `navigator.onLine` plus events. Plan decision, no new flag.
- Language: English only.

## Needs developer input

- [ ] → application-developer: mine more cases from `test/fixtures/geoVocabCases.js` and the eval set (`npm run eval:geo`). Add any missing case to the case list. Report the count.
- [ ] → application-developer: confirm `buildFilterLinks` and `chip.choices` shapes so R7 needs no change.
- [ ] → component-developer: confirm where the offline state should live (GeoCanvas local or Pinia store).
- [ ] → component-developer: confirm `.info` / `.warn` / `.error` token names in `client/src/pages/GeoCanvas.scss`.

## Changelog

- 2026-12-18: created (docs-maintainer) from plan `everything-is-good-but-groovy-hejlsberg-of-dab72cde`. Case list is the acceptance criteria.
