/**
 * Promote reviewed feedback to regression cases (REQ-20261211-geo-canvas-feedback-training).
 * Usage: npx tsx scripts/feedback-promote.mjs
 * Reads  test/fixtures/geo-canvas-feedback.reviewed.json (parser-bug + expected) and
 *        test/fixtures/geo-canvas-feedback.good.json (kept as they are).
 * Writes test/fixtures/geo-canvas-feedback.cases.json, replayed by test/geoCanvas.feedback.cases.test.js.
 * A bad report is marked solved only when its case passes on replay.
 * Approved = verdict "parser-bug" with high confidence, or "approved": true set by a person
 * ("approved": false always skips). Dedupe by query; existing cases are kept.
 */
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import { queryKey, toCase } from '../helpers/geoCanvas/feedback.ts';
import { loadIndex, loadLookups, replayQuery } from '../server/geoCanvas/replay.ts';
import { compare } from './paraphrase-check.mjs';
import { CASES_FILE, appendLabel, readLabels } from '../server/geoCanvas/feedbackStore.ts';

const dir = path.resolve('test/fixtures');

export const isApproved = (r) =>
	r.approved === true ||
	(r.approved !== false && r.verdict === 'parser-bug' && r.confidence === 'high');

/** `notes`: record id → the admin's final note (from bad.json / good.json labels). */
export function promote(existing, reviewed, good, notes = new Map()) {
	const byQuery = new Map(existing.map((c) => [queryKey(c.q), c]));
	let added = 0;
	const add = (c) => {
		const key = queryKey(c.q);
		if (byQuery.has(key)) return;
		byQuery.set(key, c);
		added += 1;
	};
	for (const r of reviewed) {
		if (r.expected && isApproved(r))
			add(toCase(r.query, r.expected, 'parser-bug', r.id, notes.get(r.id)));
	}
	for (const r of good)
		if (r.output) add(toCase(r.input.query, r.output, 'good', r.id, r.labelNote));
	// Older cases get the final note too.
	const cases = [...byQuery.values()].map((c) =>
		!c.note && notes.get(c.id) ? { ...c, note: notes.get(c.id) } : c,
	);
	return { cases, added };
}

/**
 * Replays the case of every approved review on the canvas path: `{ passing, failing }`, a failing
 * one with its `problems`. `replay(q)` gives `{ now, source }`.
 */
export async function checkCases(reviewed, cases, replay) {
	const approved = new Set(reviewed.filter(isApproved).map((r) => queryKey(r.query)));
	const passing = [];
	const failing = [];
	for (const c of cases.filter((c) => approved.has(queryKey(c.q)))) {
		const { now, source } = await replay(c.q);
		const problems = compare(c, now, source);
		if (problems.length) failing.push({ q: c.q, problems });
		else passing.push(c);
	}
	return { passing, failing };
}

/** Ids of approved bad reports whose query is one of `cases` (the passing ones): solved. */
export function solvedIds(reviewed, cases) {
	const qs = new Set(cases.map((c) => queryKey(c.q)));
	return reviewed.filter((r) => isApproved(r) && qs.has(queryKey(r.query))).map((r) => r.id);
}

if (import.meta.url === `file://${process.argv[1]}`) {
	const read = (f) => (existsSync(f) ? JSON.parse(readFileSync(f, 'utf8')) : []);
	const reviewed = read(path.join(dir, 'geo-canvas-feedback.reviewed.json'));
	const { cases, added } = promote(
		read(CASES_FILE),
		reviewed,
		read(path.join(dir, 'geo-canvas-feedback.good.json')),
		new Map(
			['bad', 'good']
				.flatMap((n) => read(path.join(dir, `geo-canvas-feedback.${n}.json`)))
				.filter((r) => r.labelNote)
				.map((r) => [r.id, r.labelNote]),
		),
	);
	writeFileSync(CASES_FILE, JSON.stringify(cases, null, '\t') + '\n');
	console.log(`${added} added, ${cases.length} cases → ${CASES_FILE}`);
	// A case that passes on replay: mark the bad report solved (labels.jsonl; the console shows it).
	// A failing one stays open (npm run feedback:open) until the parser is fixed.
	const index = await loadIndex();
	const lookups = loadLookups(index);
	const { passing, failing } = await checkCases(reviewed, cases, (q) =>
		replayQuery(q, index, lookups),
	);
	const solved = solvedIds(reviewed, passing);
	const done = new Set((await readLabels()).filter((l) => l.resolved).map((l) => l.id));
	const ts = new Date().toISOString();
	const fresh = solved.filter((id) => !done.has(id));
	for (const id of fresh) await appendLabel({ id, resolved: true, ts, by: 'promote' });
	console.log(`${fresh.length} bad reports marked solved`);
	for (const f of failing) console.log(`  not solved ${f.q}  — ${f.problems.join('; ')}`);
}
