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

## Scripts and skills

- `scripts/feedback-to-cases.mjs`: JSONL to good / bad fixtures.
- `scripts/feedback-replay.mjs`: replay records on the current parser, plus the canvas place lookups (`helpers/geoCanvas/runtimePlace.ts`: anchor, school name, user city) on local `data/schools` and `data/poi`. No user location in records: `anchor` / `user` sources are skipped by the good replay test.
- `scripts/feedback-review.mjs`: AI review of bad records (`ANTHROPIC_API_KEY`).
- `scripts/feedback-promote.mjs`: reviewed records to regression cases.
- Skill `geo-feedback-review`: review the logs, decide false report vs parser bug, promote.
- Skill `geo-vocab-evolve`: evolve the vocab and extractor in rounds from the corrected data.
