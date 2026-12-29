# REQ: Geo canvas feedback loop + intent model training

Status: phase 1 built and committed; later phases open
Source: user request (geo canvas intent rounds 20–25)

## Goal

Learn from real use of the geo canvas. Users rate each interpretation good / bad. Ratings become
labeled test records. Records grow the test suite and, later, train a small intent model.

## Corrections to the original idea

- **Bad alone is not a label.** "Bad" says something is wrong, not what. An AI reviewer reads
  each bad record and writes the expected output; a person spot-checks before it is used.
- **Good is a label.** A good record = query + chips the user accepted.
- **Train only what rules do badly.** Model scope: place stance (prefer / neutral / exclude).
  Filters, prices and place lookup stay rule-based (exact, explainable).
- **Learning ships with releases.** Records are collected continuously. Each release cycle uses
  the data collected since the last one: rules are fixed and the model is retrained, then it ships
  with the next release only if it beats the current one on the test set.
- **Privacy.** Queries are free text and may hold names, addresses or phone numbers. Scrub before
  writing; no user ids, IPs or cookies in the record (charter §11).

## Phase 1: collect (no ML)

### Client (`client/src/pages/GeoCanvas.vue`)

- After each finished interpretation (bench settled), show two buttons: 👍 Good / 👎 Bad.
- One vote per interpretation. The buttons stay 5 s after a click so the user can switch good / bad, then hide until new typing; one record is sent (user decision 2026-12-21, replaces the "Thanks" text).
- On click, POST the record (below). Fire and forget; failure is silent.

### Record payload (v1)

```json
{
	"v": 1,
	"id": "uuid",
	"ts": "2026-12-11T10:20:30.000Z",
	"rating": "good | bad",
	"input": {
		"raw": "我决定在奥斯丁买房子…",
		"lang": "zh",
		"query": "I decided to buy a house in Austin…",
		"tagged": true
	},
	"output": {
		"places": [{ "path": "tx/austin", "live": true, "stance": "prefer", "span": [27, 33] }],
		"filters": { "propertyTypes": ["single_family"] },
		"metrics": ["homeValue"],
		"dims": ["sale"]
	},
	"engine": { "extract": "<git sha or vocab version>", "model": null },
	"page": { "path": "/geo-canvas", "ua": "mobile | desktop" }
}
```

- `input.query` = text the extractor saw (after translation). `tagged` = winkNLP tags were used.
- `output` = compact form of `Parsed.chips` (live and struck), not the whole object.
- `engine.extract` lets us replay a record against the version that produced it.

### Server

- `POST /api/geo-canvas/feedback` in `server/routes/` (thin adapter). Validate shape and size
  (raw ≤ 500 chars), scrub PII (emails, phones, street numbers → `<pii>`), rate-limit per IP
  (IP not stored).
- Append one JSON line per record to `logs/geo-canvas-feedback/YYYY-MM-DD.jsonl` (server adds
  `ts` if missing). Log the step with the request id (charter §11).
- Prod storage: same JSONL shipped to the existing log pipeline / S3. Decide in open questions.

### Tooling

- `scripts/feedback-to-cases.mjs`: read the JSONL, dedupe by `input.query`, write:
  - good → `test/fixtures/geo-canvas-feedback.good.json` (replayed as regression tests),
  - bad → `test/fixtures/geo-canvas-feedback.bad.json` (input for the AI reviewer).

### AI review of bad records

- `scripts/feedback-review.mjs` sends each bad record (scrubbed `input.query` + `output`) to the
  Claude API with a fixed prompt: the output schema, the stance rules (prefer / neutral /
  exclude, last decision wins) and a few solved examples from the intent tests.
- The AI returns `expected` in the same shape as `output`, plus a one-line `reason` and a
  `confidence` (high / low). Batch run, no real-time calls.
- Results go to `test/fixtures/geo-canvas-feedback.reviewed.json`. Low confidence or a reason that
  says "unclear" → `notes/research/geo-canvas-feedback-review.md` for a person.
- A person spot-checks a sample (e.g. 10% of high confidence) before the release cycle. Approved
  records become intent test cases and training rows.
- The AI also tags the likely cause (missing cue word, wrong place, filter, translation) so rule
  fixes can be grouped.

## Phase 1.5: buffer, admin, live view

- Server buffers records; flush every 10 min, at 100 records, and on shutdown.
- Admin page `/geo/console` behind `ADMIN_TOKEN`: live records over WebSocket, KPIs, charts, mark good / bad with a note (labels in `labels.jsonl`).
- Skills `geo-feedback-review` and `geo-vocab-evolve` close the loop.
- Docs: `docs/geo-canvas-feedback.md`.

## Phase 2: richer labels (optional)

- On 👎, let the user tap the wrong chip: toggle a place prefer / exclude, or remove a chip.
  The corrected output becomes `expected` in the record; the AI reviewer only checks it.

## Phase 3: train (only when data is enough)

Start when there are ≥ 2,000 labeled place examples (good + reviewed bad + rule-generated).

1. **Dataset:** one row per place mention: `{ text, span, label: prefer | neutral | exclude }`.
   Sources: feedback records, all test cases, and rule-labeled synthetic queries (the rules are
   the teacher). Split 80 / 10 / 10 by query, never by row.
2. **Model:** small text classifier.
   - TensorFlow.js: Universal Sentence Encoder lite + dense head. Trains in Node, runs in the NLP
     worker. ~25 MB.
   - Recommended instead: fine-tune a small pretrained model (e.g. MiniLM / DistilBERT) in Python,
     export ONNX, run with transformers.js in the same worker. Fewer examples needed, ~20–60 MB
     quantized.
3. **Gate:** ship only if it passes all intent tests and beats the rules + sentiment fallback on
   the held-out set.
4. **Use:** cue words still win. The model replaces the winkNLP sentiment fallback when no cue
   decides. `engine.model` records the model version in feedback.
5. **Loop (per release):** collect → AI review of bad records → person spot-check → fix rules +
   retrain → gate → ship with the next release.

## Acceptance

Phase 1:

- [x] Good / Bad buttons after each interpretation; one rating per query.
- [x] POST stores one scrubbed JSONL line with timestamp; invalid payloads rejected.
- [x] No personal data in records (unit test on the scrubber).
- [x] `feedback-to-cases` turns good records into replayable tests.
- [x] `feedback-review` writes `expected` + `reason` + `confidence` for every bad record; low
      confidence lands in the review note.
- [ ] Tests, lint, build:vite pass. User runs e2e.

Phase 1.5:

- [x] Records are buffered and flushed (10 min / 100 / shutdown).
- [x] `/geo/console` needs a login; no `ADMIN_TOKEN` means the feature is off (404).
- [x] New records, labels and stats arrive live over WebSocket; the client reconnects with backoff.
- [x] Admin can flip a rating and add a note; the latest label wins.
- [x] Page is noindex and has no SSR data.
- [ ] User runs e2e: login, live record, flip, reconnect.

## Open questions

- Prod storage for the JSONL (S3 bucket / log pipeline)?
- Consent text near the buttons ("Your query is saved to improve search")?
- Who spot-checks the AI review, and what sample size?
- Claude API key and model for the review script (batch, low cost model is enough).
