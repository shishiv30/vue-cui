/**
 * Promote reviewed feedback to regression cases (REQ-20261211-geo-canvas-feedback-training).
 * Usage: npx tsx scripts/feedback-promote.mjs
 * Reads  test/fixtures/geo-canvas-feedback.reviewed.json (parser-bug + expected) and
 *        test/fixtures/geo-canvas-feedback.good.json (kept as they are).
 * Writes test/fixtures/geo-canvas-feedback.cases.json, replayed by test/geoCanvas.feedback.cases.test.js.
 * Approved = verdict "parser-bug" with high confidence, or "approved": true set by a person
 * ("approved": false always skips). Dedupe by query; existing cases are kept.
 */
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import { appendLabel, readLabels } from '../server/geoCanvas/feedbackStore.ts';

const dir = path.resolve('test/fixtures');
export const OUT = path.join(dir, 'geo-canvas-feedback.cases.json');

/** A case in the assertion shape of the vocab cases test, from an expected output. */
export function toCase(query, expected, source, id) {
	const live = expected.places.filter((p) => p.live);
	const stances = {};
	for (const p of expected.places) if (p.stance) stances[p.path] = p.stance;
	return {
		q: query,
		filter: expected.filters || {},
		metrics: expected.metrics || [],
		dims: expected.dims || [],
		places: live.map((p) => p.path),
		stances,
		expected,
		source,
		id,
	};
}

export const isApproved = (r) =>
	r.approved === true ||
	(r.approved !== false && r.verdict === 'parser-bug' && r.confidence === 'high');

export function promote(existing, reviewed, good) {
	const byQuery = new Map(existing.map((c) => [c.q.trim().toLowerCase(), c]));
	let added = 0;
	const add = (c) => {
		const key = c.q.trim().toLowerCase();
		if (byQuery.has(key)) return;
		byQuery.set(key, c);
		added += 1;
	};
	for (const r of reviewed) {
		if (r.expected && isApproved(r)) add(toCase(r.query, r.expected, 'parser-bug', r.id));
	}
	for (const r of good) if (r.output) add(toCase(r.input.query, r.output, 'good', r.id));
	return { cases: [...byQuery.values()], added };
}

/** Ids of reviewed bad reports that are approved and now a case: solved. */
export function solvedIds(reviewed, cases) {
	const qs = new Set(cases.map((c) => c.q.trim().toLowerCase()));
	return reviewed
		.filter((r) => isApproved(r) && qs.has(String(r.query).trim().toLowerCase()))
		.map((r) => r.id);
}

if (import.meta.url === `file://${process.argv[1]}`) {
	const read = (f) => (existsSync(f) ? JSON.parse(readFileSync(f, 'utf8')) : []);
	const { cases, added } = promote(
		read(OUT),
		read(path.join(dir, 'geo-canvas-feedback.reviewed.json')),
		read(path.join(dir, 'geo-canvas-feedback.good.json')),
	);
	writeFileSync(OUT, JSON.stringify(cases, null, '\t') + '\n');
	console.log(`${added} added, ${cases.length} cases → ${OUT}`);
	// Fixed and now a test case: mark the bad report solved (labels.jsonl; the console shows it).
	const solved = solvedIds(read(path.join(dir, 'geo-canvas-feedback.reviewed.json')), cases);
	const done = new Set((await readLabels()).filter((l) => l.resolved).map((l) => l.id));
	const ts = new Date().toISOString();
	const fresh = solved.filter((id) => !done.has(id));
	for (const id of fresh)
		await appendLabel({ id, resolved: true, note: 'fixed', ts, by: 'promote' });
	console.log(`${fresh.length} bad reports marked solved`);
}
