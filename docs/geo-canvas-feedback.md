# Geo canvas feedback and admin

Users rate each geo canvas result (Good / Bad). An admin reviews the stream live and corrects labels. The data feeds the parser (`geo-feedback-review`, `geo-vocab-evolve`). Requirement: `notes/requirements/REQ-20261211-geo-canvas-feedback-training.md`.

## Flow

1. `GeoCanvas.vue` POSTs one scrubbed record per rating to `/api/geo-canvas/feedback`. Good / Bad shows as soon as there is typed text, so a user can vote before any search ran: that record has `input.searched: false`, `query: ''` and an empty output (stuck before a search). Only a vote clears the raw text; Enter and the auto search (2 s idle, `AUTO_SEARCH_MS`) keep it. While the user types, a line under the input (`.geo-canvas-fuse`) fills over those 2 s and restarts on each key. Records without `searched` are old searched ones (`true`).
   - **Changing a vote:** after a click both buttons stay for 5 s (`VOTE_OPEN_MS`) with the picked one `.selected`, and the user can switch between Good and Bad. The client holds the vote and sends one record with the last choice: when the 5 s end, when new typing starts, or when the page is left. So a vote reaches the console up to 5 s after the click. The buttons then hide until the next typing.
2. `server/geoCanvas/feedbackBuffer.ts` queues it in memory. It flushes to `logs/geo-canvas-feedback/YYYY-MM-DD.jsonl` every 10 minutes, at 100 queued records, and on SIGTERM / SIGINT.
3. Each queued record is pushed to admin pages over WebSocket.
4. Admin labels go to `logs/geo-canvas-feedback/labels.jsonl` (append only). The latest rating and note per `id` win (`applyLabels`). `resolved: true` sticks and locks the note: later notes are ignored, so the final note stays as training data.

## Report id

Each record gets a UUID `id` on the server. The same `id` is used in the day file, `labels.jsonl`, the open list (`feedback:open`) and the regression case, so one report can be followed from vote to fix. In the console, open a row and click the short id to copy the full one. Paraphrases (`test/fixtures/geoParaphrases.json`) have no id, only `seed`, the report they came from.

## Days are UTC

Day files and the day filter use UTC days. `listDays` includes days that are only in the buffer, so a report shows before the first flush of the day. The console follows a new UTC day when a live record arrives (`addRecord` in `client/src/store.ts`).

## Admin page

`/geo/console` (`client/src/pages/GeoConsole.vue`, noindex, no SSR data). Set `ADMIN_TOKEN` in `.env.local`. Without it the admin routes return 404 and the feature is off.

Page: login, status strip (ws state, pending, next flush, engine), KPI tiles, ratings line, bad-cause bar (first word of bad queries), good/bad donut, filters (day, rating, search), record list (50 rows per page) with Mark good / Mark bad and a note.

Two tabs:

- **Feedback**: each row shows the input on one truncated line (full text on hover: the query, or the raw text when no search ran). Open the row to see the output JSON. `output` is `null` when no search ran (`input.searched: false`).
  - **Mark fixed** (`/fix`): the server replays the text on the canvas path. It refuses while the report is not really fixed and shows why: `still no search` or `same output as reported` (`notFixedReason`). A workplace report with no saved city skips the second check: the admin decides. On success the output becomes a regression case and the report is `resolved`. This proves the output changed, not that it is right: check the output first.
  - **Won't fix**: ignores a bad report sent by mistake (`wontfix: true`). It stays in the list, greyed, but leaves the counts, the charts and `npm run feedback:cases`, so no script sees it. **Reopen** undoes it.
  - A resolved report shows its note read-only.
- **Tests**: the last test round from `npm run test:geo-report` (all `test/geoCanvas.*.test.js`, written to `test/results/geo-canvas.json`, gitignored). Failed tests are listed first and highlighted. `createdAt` = the first round a test was seen.

## Endpoints

| Method | Path | Notes |
| --- | --- | --- |
| GET | `/api/admin/geo-canvas/tests` | Last test round (`runAt`, `total`, `failed`, `tests`). Empty when never run. |
| POST | `/api/admin/login` | `{ token }` then 204 and an HttpOnly cookie (12 h). 401 on a wrong token. |
| GET | `/api/admin/geo-canvas/records?day=&rating=&q=` | `{ days, day, stats, records }`. Admin cookie needed. |
| POST | `/api/admin/geo-canvas/label` | `{ id, rating?, note?, wontfix? }` (at least one) then 204. Broadcasts `label`. 409 for a note or `wontfix` on a resolved report. |
| POST | `/api/admin/geo-canvas/fix` | `{ id, day, note? }` then `{ case }`. Adds the regression case, marks the report resolved, broadcasts `label`. 409 `not fixed: <reason>` with the current output (`now`); 404 unknown record; 503 geo data not loaded. |
| WS | `/ws/admin/geo-canvas` | Admin cookie needed, else 401. |

## WebSocket messages

`{ type, data }`:

- `hello`: `{ stats, records }` on connect (today, newest first, max 200).
- `record`: one new feedback record.
- `flushed`: `{ count, files }` after a buffer flush.
- `stats`: `{ total, good, bad, flipped, pending, lastFlush, engine }` every 10 s.
- `label`: `{ id, rating?, note?, resolved?, wontfix? }` after an admin label or fix.

The client reconnects with backoff (1 s doubling to 30 s): `client/src/utils/adminSocket.ts`.

## Reply message

The canvas shows a short, friendly reply (`<p class="geo-canvas-reply" aria-live="polite">`, tone class `.info` / `.warn` / `.error`) instead of the old hidden status text. `helpers/geoCanvas/reply.ts` (`buildReply(parsed, rawQuery, outcome)`) picks at most 3 sentences: what we understood, why (typo fix, ambiguity, a changed mind, an unsupported filter), and a next step. Wordings live in `data/comps/geoReplyTemplates.js` (36 case keys, 81 wordings, 2-3 each, picked by a hash of the query; English only). Errors (empty input, nothing understood, unknown place, data loading, network, translation) get a friendly line. Offline (`navigator.onLine`, the `online` / `offline` events, or a failed fetch) appends "you're offline, the links may not work yet". A template can link its own words: `[[words:slot]]` renders "words" as a link to the slot's href ("here are homes around them" opens the POI search). Tests: `test/geoCanvas.reply.test.js`; `npm run eval:geo` prints reply coverage.

## Scripts and skills

- `scripts/feedback-to-cases.mjs`: JSONL to good / bad fixtures.
- `server/geoCanvas/replay.ts`: runs one query on the canvas path; shared by "Mark fixed", the scripts and the tests. School and POI rows include the sidecar aliases.
- `scripts/feedback-replay.mjs`: replay records on the current parser with the winkNLP tags the browser uses, plus the canvas place lookups (`helpers/geoCanvas/runtimePlace.ts`: anchor, school name, user city) on local `data/schools` and `data/poi`. Records keep the user's city (`input.near`, "Austin TX"; never the point), used by the replay; older records have none, so `anchor` / `user` sources are skipped by the good replay test.
- `scripts/feedback-review.mjs`: AI review of bad records (`ANTHROPIC_API_KEY`).
- `scripts/feedback-promote.mjs`: reviewed records to regression cases (with report `id` and note); replays each approved case and marks the bad report resolved (`by: 'promote'`) only when it passes. A failing one is printed and stays on the open list.
- `npm run feedback:open` (`scripts/feedback-open.mjs`): cases → replay → paraphrase check → list of unsolved bad reports in `test/fixtures/geo-canvas-feedback.open.json` (`open` to fix, `unclear` for a person), plus up to 20 failing paraphrases.
- `npm run paraphrase:check` (`scripts/paraphrase-check.mjs`): replays `test/fixtures/geoParaphrases.json` on the canvas path and sets `status`. `pass` rows are asserted by `test/geoCanvas.paraphrase.test.js` and scored by the eval; `fail` rows join the open list; `bad-expect` rows are skipped.
- `scripts/geo-eval.mjs` (`npm run eval:geo`): scores the parser on all case files (exact match, precision / recall per field, place right / wrong / missed, false-positive and ambiguity rate, parse p50 / p95). Cases are split by a hash of the query into tune (80%) and holdout (20%). `geo-vocab-evolve` fixes tune failures only and never reads or tunes on holdout. The run is written to `test/results/geo-eval-last.json`; the committed baseline is `test/fixtures/geo-eval-baseline.json`. `npm run eval:geo -- --tune-failures` lists the failing tune queries (the only list `geo-vocab-evolve` may read). `npm run eval:geo -- --compare` exits 1 when a metric (including ambiguity rate and guessed-chip rate, lower is better) drops more than 0.005 (holdout 0.01); `test/geoCanvas.eval.test.js` runs the same check in `npm test`. After an intended gain: `npm run eval:geo -- --write-baseline`.
- Skill `geo-feedback-review`: review the logs, decide false report vs parser bug, promote.
- Chip confidence (`helpers/geoCanvas/extract.ts`): every chip has `source` (`regex` | `alias` | `fuzzy` | `pos`) and `level` (`exact` | `fuzzy` | `guessed`); `Chip.corrected` is gone (use `level === 'fuzzy'`). A chip that lost a conflict carries `why` (`WHY` in extract.ts, one rule per type with a priority: overlap, negation, compare, change of mind, contrast, later mention, later filter; a spell fix says `fuzzy:typo`). The eval reports exact / fuzzy / guessed chip counts; round 24 in `geoVocabCases.js` has one case per conflict type (`why: [...]`).
- Ambiguity: when two same-type places in different states score within `AMBIGUITY_GAP` (geoQuery.ts, log10 scale, 1.0 = 10x population, tuned on eval: about 3.6% of eval cases), the place chip keeps the top pick, gets `level: 'guessed'` and `choices` (both places). Signals split a pair first, in order: user location, previous search, geo alias; population decides only when the gap is wide. The caller passes `{ user, previous }` as the optional 5th argument of `extractQuery` (the parser stays pure). `GeoCanvas.vue` shows the choice as chip buttons (`.geo-canvas-choice`); a pick is stored as the previous search and the query reruns. Fuzzy chips use `.chip.fuzzy`.
- Skill `geo-vocab-evolve`: evolve the vocab and extractor in rounds from the corrected data.
