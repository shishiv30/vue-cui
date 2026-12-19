# Geo canvas feedback and admin

Users rate each geo canvas result (Good / Bad). An admin reviews the stream live and corrects labels. The data feeds the parser (`geo-feedback-review`, `geo-vocab-evolve`). Requirement: `notes/requirements/REQ-20261211-geo-canvas-feedback-training.md`.

## Flow

1. `GeoCanvas.vue` POSTs one scrubbed record per rating to `/api/geo-canvas/feedback`. Good / Bad shows as soon as there is typed text, so a user can vote before any search ran: that record has `input.searched: false`, `query: ''` and an empty output (stuck before a search). Only a vote clears the raw text; Enter and the auto search (2 s idle) keep it. Records without `searched` are old searched ones (`true`).
2. `server/geoCanvas/feedbackBuffer.ts` queues it in memory. It flushes to `logs/geo-canvas-feedback/YYYY-MM-DD.jsonl` every 10 minutes, at 100 queued records, and on SIGTERM / SIGINT.
3. Each queued record is pushed to admin pages over WebSocket.
4. Admin labels go to `logs/geo-canvas-feedback/labels.jsonl` (append only). The latest label per `id` wins (`applyLabels`).

## Admin page

`/geo/console` (`client/src/pages/GeoConsole.vue`, noindex, no SSR data). Set `ADMIN_TOKEN` in `.env.local`. Without it the admin routes return 404 and the feature is off.

Page: login, status strip (ws state, pending, next flush, engine), KPI tiles, ratings line, bad-cause bar (first word of bad queries), good/bad donut, filters (day, rating, search), record list (50 rows per page) with Mark good / Mark bad and a note.

Two tabs:

- **Feedback**: each row shows the input on one truncated line (full text on hover: the query, or the raw text when no search ran). Open the row to see the output JSON. `output` is `null` when no search ran (`input.searched: false`).
- **Tests**: the last test round from `npm run test:geo-report` (all `test/geoCanvas.*.test.js`, written to `test/results/geo-canvas.json`, gitignored). Failed tests are listed first and highlighted. `createdAt` = the first round a test was seen.

## Endpoints

| Method | Path | Notes |
| --- | --- | --- |
| GET | `/api/admin/geo-canvas/tests` | Last test round (`runAt`, `total`, `failed`, `tests`). Empty when never run. |
| POST | `/api/admin/login` | `{ token }` then 204 and an HttpOnly cookie (12 h). 401 on a wrong token. |
| GET | `/api/admin/geo-canvas/records?day=&rating=&q=` | `{ days, day, stats, records }`. Admin cookie needed. |
| POST | `/api/admin/geo-canvas/label` | `{ id, rating, note? }` then 204. Broadcasts `label`. |
| WS | `/ws/admin/geo-canvas` | Admin cookie needed, else 401. |

## WebSocket messages

`{ type, data }`:

- `hello`: `{ stats, records }` on connect (today, newest first, max 200).
- `record`: one new feedback record.
- `flushed`: `{ count, files }` after a buffer flush.
- `stats`: `{ total, good, bad, flipped, pending, lastFlush, engine }` every 10 s.
- `label`: `{ id, rating, by }` after an admin label.

The client reconnects with backoff (1 s doubling to 30 s): `client/src/utils/adminSocket.ts`.

## Reply message

The canvas shows a short, friendly reply (`<p class="geo-canvas-reply" aria-live="polite">`, tone class `.info` / `.warn` / `.error`) instead of the old hidden status text. `helpers/geoCanvas/reply.ts` (`buildReply(parsed, rawQuery, outcome)`) picks at most 3 sentences: what we understood, why (typo fix, ambiguity, a changed mind, an unsupported filter), and a next step. Wordings live in `data/comps/geoReplyTemplates.js` (36 case keys, 81 wordings, 2-3 each, picked by a hash of the query; English only). Errors (empty input, nothing understood, unknown place, data loading, network, translation) get a friendly line. Offline (`navigator.onLine`, the `online` / `offline` events, or a failed fetch) appends "you're offline, the links may not work yet". Tests: `test/geoCanvas.reply.test.js`; `npm run eval:geo` prints reply coverage.

## Scripts and skills

- `scripts/feedback-to-cases.mjs`: JSONL to good / bad fixtures.
- `scripts/feedback-replay.mjs`: replay records on the current parser, plus the canvas place lookups (`helpers/geoCanvas/runtimePlace.ts`: anchor, school name, user city) on local `data/schools` and `data/poi`. No user location in records: `anchor` / `user` sources are skipped by the good replay test.
- `scripts/feedback-review.mjs`: AI review of bad records (`ANTHROPIC_API_KEY`).
- `scripts/feedback-promote.mjs`: reviewed records to regression cases.
- `scripts/geo-eval.mjs` (`npm run eval:geo`): scores the parser on all case files (exact match, precision / recall per field, place right / wrong / missed, false-positive and ambiguity rate, parse p50 / p95). Cases are split by a hash of the query into tune (80%) and holdout (20%). `geo-vocab-evolve` fixes tune failures only and never reads or tunes on holdout. The run is written to `test/results/geo-eval-last.json`; the committed baseline is `test/fixtures/geo-eval-baseline.json`. `npm run eval:geo -- --tune-failures` lists the failing tune queries (the only list `geo-vocab-evolve` may read). `npm run eval:geo -- --compare` exits 1 when a metric (including ambiguity rate and guessed-chip rate, lower is better) drops more than 0.005 (holdout 0.01); `test/geoCanvas.eval.test.js` runs the same check in `npm test`. After an intended gain: `npm run eval:geo -- --write-baseline`.
- Skill `geo-feedback-review`: review the logs, decide false report vs parser bug, promote.
- Chip confidence (`helpers/geoCanvas/extract.ts`): every chip has `source` (`regex` | `alias` | `fuzzy` | `pos`) and `level` (`exact` | `fuzzy` | `guessed`); `Chip.corrected` is gone (use `level === 'fuzzy'`). A chip that lost a conflict carries `why` (`WHY` in extract.ts, one rule per type with a priority: overlap, negation, compare, change of mind, contrast, later mention, later filter; a spell fix says `fuzzy:typo`). The eval reports exact / fuzzy / guessed chip counts; round 24 in `geoVocabCases.js` has one case per conflict type (`why: [...]`).
- Ambiguity: when two same-type places in different states score within `AMBIGUITY_GAP` (geoQuery.ts, log10 scale, 1.0 = 10x population, tuned on eval: about 3.6% of eval cases), the place chip keeps the top pick, gets `level: 'guessed'` and `choices` (both places). Signals split a pair first, in order: user location, previous search, geo alias; population decides only when the gap is wide. The caller passes `{ user, previous }` as the optional 5th argument of `extractQuery` (the parser stays pure). `GeoCanvas.vue` shows the choice as chip buttons (`.geo-canvas-choice`); a pick is stored as the previous search and the query reruns. Fuzzy chips use `.chip.fuzzy`.
- Skill `geo-vocab-evolve`: evolve the vocab and extractor in rounds from the corrected data.
