/**
 * Paraphrase mining check: replay AI-written rephrasings of real reports on the full canvas path.
 * Usage: npm run paraphrase:check
 * Reads/writes test/fixtures/geoParaphrases.json: rows { q, seed, expect: { places, filter, dims,
 * metrics }, status }. Sets status to pass | fail; a row a person or the fixer marked
 * `bad-expect` is skipped (its expectation is wrong, never bend the parser to it).
 * Failing rows join `npm run feedback:open`; passing rows are asserted by
 * test/geoCanvas.paraphrase.test.js and scored by the eval.
 */
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import { loadIndex, loadLookups, replayQuery } from '../server/geoCanvas/replay.ts';

export const FILE = path.resolve('test/fixtures/geoParaphrases.json');

/** Problems of one replay against an expectation; empty = pass. The one rule for paraphrases,
 * feedback cases, promote and the open list. */
export function compare(expect, now, source) {
	const out = [];
	if (JSON.stringify(sortKeys(now.filters)) !== JSON.stringify(sortKeys(expect.filter || {})))
		out.push(`filter ${JSON.stringify(now.filters)}`);
	for (const d of expect.dims || []) if (!now.dims.includes(d)) out.push(`dim ${d} missing`);
	for (const m of expect.metrics || [])
		if (!now.metrics.includes(m)) out.push(`metric ${m} missing`);
	// An anchor place ("my workplace") follows the user's location, and `locate` asks for it: not
	// asserted (the record's location is not kept).
	if (source !== 'anchor' && source !== 'locate' && expect.places) {
		const got = now.places
			.filter((p) => p.live)
			.map((p) => p.path)
			.sort();
		if (JSON.stringify(got) !== JSON.stringify([...expect.places].sort()))
			out.push(`places ${JSON.stringify(got)}`);
	}
	// Only "exclude" changes the search; "prefer" is display only.
	for (const [path, stance] of Object.entries(expect.stances || {}))
		if (stance === 'exclude' && now.places.find((p) => p.path === path)?.stance !== stance)
			out.push(`${path} not excluded`);
	return out;
}

const sortKeys = (o = {}) =>
	Object.fromEntries(Object.entries(o).sort(([a], [b]) => a.localeCompare(b)));

export const readRows = () => (existsSync(FILE) ? JSON.parse(readFileSync(FILE, 'utf8')) : []);

if (import.meta.url === `file://${process.argv[1]}`) {
	const rows = readRows();
	const index = await loadIndex();
	const lookups = loadLookups(index);
	const count = { pass: 0, fail: 0, 'bad-expect': 0 };
	for (const r of rows) {
		if (r.status === 'bad-expect') {
			count['bad-expect'] += 1;
			continue;
		}
		const { now, source } = await replayQuery(r.q, index, lookups);
		const problems = compare(r.expect, now, source);
		r.status = problems.length ? 'fail' : 'pass';
		r.problems = problems.length ? problems : undefined;
		count[r.status] += 1;
	}
	writeFileSync(FILE, JSON.stringify(rows, null, '\t') + '\n');
	const rate = rows.length ? Math.round((count.pass / (count.pass + count.fail || 1)) * 100) : 0;
	console.log(
		`${rows.length} paraphrases: ${count.pass} pass, ${count.fail} fail, ${count['bad-expect']} bad-expect (${rate}% pass)`,
	);
}
