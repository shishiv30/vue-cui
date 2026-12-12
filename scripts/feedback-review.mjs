/**
 * AI review of bad geo canvas feedback (REQ-20261211-geo-canvas-feedback-training).
 * Usage: ANTHROPIC_API_KEY=… npx tsx scripts/feedback-review.mjs
 * Reads  test/fixtures/geo-canvas-feedback.bad.json (from feedback-to-cases.mjs), plus the optional
 *        .replay.json (feedback-replay.mjs) and .cases.json (feedback-promote.mjs) for hints.
 * Writes test/fixtures/geo-canvas-feedback.reviewed.json: { id, query, output, expected, reason,
 *        confidence, cause, falseReport, why, hints, verdict } with
 *        verdict = 'false-report' | 'parser-bug' | 'unclear'.
 * Hints (heuristics, before the AI call): replay changed, admin label, same query rated good,
 * output equals an existing test case expectation. "unclear" → notes/research/geo-canvas-feedback-review.md.
 * Batch run; records already reviewed (same id) are skipped.
 */
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import path from 'node:path';

const MODEL = process.env.REVIEW_MODEL || 'claude-haiku-5-5';
const IN = path.resolve('test/fixtures/geo-canvas-feedback.bad.json');
const OUT = path.resolve('test/fixtures/geo-canvas-feedback.reviewed.json');
const DIR = path.resolve('test/fixtures');
const REPLAY = path.join(DIR, 'geo-canvas-feedback.replay.json');
const CASES = path.join(DIR, 'geo-canvas-feedback.cases.json');
const NOTE = path.resolve('notes/research/geo-canvas-feedback-review.md');

const PROMPT = `You review a real-estate geo search parser. A user rated its output "bad".
Return the output the parser should have produced.

Output schema (same as the input "output"):
{ "places": [{ "path": "st/city", "live": bool, "stance": "prefer" | "exclude" | null,
  "span": [start, end] }], "filters": {}, "metrics": [], "dims": [] }

Stance rules:
- The query is read as a stream: the last decision wins. Earlier places the user moved away
  from stay in the list with live=false.
- "not / dont like / hate / anything but X" → X stance "exclude", live=false.
- "prefer / love / back to / decided on X", or X wins a comparison ("X is better than Y") →
  stance "prefer". The loser is "exclude".
- A contrast word (but, however, anyway, though…) splits the query: the part after it wins.
- Plain mentions → stance null, live=true.

Examples:
- "san jose ca 2bed let's change to san mateo back to san jose" → ca/san-jose live prefer;
  ca/san-mateo live=false.
- "house in austin, I dont like buy house in san jose" → tx/austin live; ca/san-jose exclude.
- "austin is better than dallas" → tx/austin prefer; tx/dallas exclude.

You also get "hints" (replay changed, admin label, same query rated good, output equals a test
case). Decide if this is a false report: the user said bad but the output was right. Then
"expected" equals the output and "falseReport" is true.

Reply with JSON only:
{ "expected": <output>, "falseReport": bool, "why": "<one line>", "reason": "<one line>",
  "confidence": "high" | "low",
  "cause": "cue word" | "wrong place" | "filter" | "translation" | "other" }`;

export function parseReply(text) {
	const json = text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1);
	const r = JSON.parse(json);
	if (!r.expected || !Array.isArray(r.expected.places)) throw new Error('no expected');
	return {
		expected: r.expected,
		reason: String(r.reason || ''),
		confidence: r.confidence === 'high' ? 'high' : 'low',
		cause: String(r.cause || 'other'),
		falseReport: r.falseReport === true,
		why: String(r.why || ''),
	};
}

const sameJson = (a, b) => JSON.stringify(a) === JSON.stringify(b);

/**
 * Evidence before the AI call. `replay` = row from feedback-replay (or undefined),
 * `cases` = promoted cases ({ q, source, id, ... } plus the output they came from, if any).
 * `strong` = output equals an existing test case expectation (no AI needed).
 */
export function heuristics(record, replay, cases = []) {
	const hints = [];
	let strong = false;
	if (replay?.status === 'changed')
		hints.push('replay changed: parser output moved since the report');
	if (record.labeledBy === 'admin') hints.push('admin label: kept bad');
	if (record.userRating === 'good') hints.push('user first rated good, then flipped');
	if (record.goodVotes > 0) {
		hints.push(`same query rated good ${record.goodVotes}x (bad ${record.badVotes}x)`);
	}
	const key = record.input.query.trim().toLowerCase();
	const hit = cases.find((c) => c.q.trim().toLowerCase() === key && c.expected);
	if (hit && sameJson(hit.expected, record.output)) {
		hints.push('output equals an existing test case expectation');
		strong = true;
	}
	return { hints, strong };
}

/** Final verdict from heuristics and the AI reply (reply may be null when strong). */
export function verdictOf({ strong, goodVotes = 0, badVotes = 0 }, reply) {
	if (strong) return 'false-report';
	if (!reply || reply.confidence === 'low') return 'unclear';
	if (reply.falseReport)
		return goodVotes > badVotes || reply.confidence === 'high' ? 'false-report' : 'unclear';
	return 'parser-bug';
}

async function review(record, key, hints, replay) {
	const res = await fetch('https://api.anthropic.com/v1/messages', {
		method: 'POST',
		headers: {
			'content-type': 'application/json',
			'x-api-key': key,
			'anthropic-version': '2023-06-01',
		},
		body: JSON.stringify({
			model: MODEL,
			max_tokens: 1024,
			system: PROMPT,
			messages: [
				{
					role: 'user',
					content: JSON.stringify({
						query: record.input.query,
						output: record.output,
						hints,
						replayOutput: replay?.now,
					}),
				},
			],
		}),
	});
	if (!res.ok) throw new Error(`API ${res.status}`);
	const body = await res.json();
	return parseReply(body.content?.[0]?.text || '');
}

if (import.meta.url === `file://${process.argv[1]}`) {
	const key = process.env.ANTHROPIC_API_KEY;
	if (!key) {
		console.error('Set ANTHROPIC_API_KEY');
		process.exit(1);
	}
	const bad = existsSync(IN) ? JSON.parse(readFileSync(IN, 'utf8')) : [];
	const done = existsSync(OUT) ? JSON.parse(readFileSync(OUT, 'utf8')) : [];
	const seen = new Set(done.map((r) => r.id));
	const read = (f) => (existsSync(f) ? JSON.parse(readFileSync(f, 'utf8')) : []);
	const replays = new Map(read(REPLAY).map((r) => [r.id, r]));
	const cases = read(CASES);
	for (const record of bad) {
		if (seen.has(record.id)) continue;
		try {
			const replay = replays.get(record.id);
			const { hints, strong } = heuristics(record, replay, cases);
			const base = { id: record.id, query: record.input.query, output: record.output, hints };
			if (strong) {
				const r = { expected: record.output, reason: 'matches a test case', confidence: 'high' };
				done.push({
					...base,
					...r,
					cause: 'other',
					falseReport: true,
					why: hints.at(-1),
					verdict: 'false-report',
				});
				console.log(`${record.id} false-report (test case)`);
				continue;
			}
			const r = await review(record, key, hints, replay);
			const verdict = verdictOf({ strong, ...record }, r);
			done.push({ ...base, ...r, verdict });
			console.log(`${record.id} ${verdict} ${r.confidence} ${r.cause}`);
		} catch (err) {
			console.error(`${record.id} failed: ${err.message}`);
		}
	}
	mkdirSync(path.dirname(OUT), { recursive: true });
	writeFileSync(OUT, JSON.stringify(done, null, '\t') + '\n');
	const unsure = done.filter((r) => r.verdict === 'unclear' || r.confidence === 'low');
	const note = [
		'# Geo canvas feedback: records for a person to review',
		'',
		'Written by `scripts/feedback-review.mjs`. Low confidence or "unclear" AI reviews.',
		'',
		...unsure.map((r) => `- [ ] \`${r.id}\` "${r.query}": ${r.reason} (${r.cause})`),
		'',
	].join('\n');
	writeFileSync(NOTE, note);
	console.log(`${done.length} reviewed, ${unsure.length} need a person → ${NOTE}`);
}
