/**
 * Unsolved bad reports: the work list for an AI fix round (geo-vocab-evolve).
 * Usage: npm run feedback:open   (runs after feedback:cases + feedback:replay)
 * Reads  test/fixtures/geo-canvas-feedback.{bad,replay,reviewed,cases}.json
 * Writes test/fixtures/geo-canvas-feedback.open.json
 * Open = a bad record that is not resolved, not judged false-report, and whose query is not a
 * passing case yet. `unclear` records are listed apart: a person decides them, never the AI.
 */
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import path from 'node:path';

const dir = path.resolve('test/fixtures');
export const OUT = path.join(dir, 'geo-canvas-feedback.open.json');
const read = (n) => {
	const f = path.join(dir, `geo-canvas-feedback.${n}.json`);
	return existsSync(f) ? JSON.parse(readFileSync(f, 'utf8')) : [];
};
const key = (q) => String(q).trim().toLowerCase();

export function openReports({ bad, replay, reviewed, cases }) {
	const now = new Map(replay.map((r) => [r.id, r]));
	const verdict = new Map(reviewed.map((r) => [r.id, r]));
	const solved = new Set(cases.map((c) => key(c.q)));
	const open = [];
	const unclear = [];
	for (const r of bad) {
		const v = verdict.get(r.id);
		if (r.resolved || v?.verdict === 'false-report' || solved.has(key(r.input.query))) continue;
		const row = {
			id: r.id,
			query: r.input.query,
			badVotes: r.badVotes,
			seen: r.output,
			now: now.get(r.id)?.now ?? null,
			changed: now.get(r.id)?.status === 'changed',
			verdict: v?.verdict ?? 'unreviewed',
			reason: v?.reason ?? r.labelNote ?? '',
		};
		(v?.verdict === 'unclear' ? unclear : open).push(row);
	}
	return { open, unclear };
}

if (import.meta.url === `file://${process.argv[1]}`) {
	const result = openReports({
		bad: read('bad'),
		replay: read('replay'),
		reviewed: read('reviewed'),
		cases: read('cases'),
	});
	writeFileSync(OUT, JSON.stringify(result, null, '\t') + '\n');
	console.log(
		`${result.open.length} open, ${result.unclear.length} unclear (for a person) → ${OUT}`,
	);
	for (const r of result.open)
		console.log(`  open   ${r.query}${r.reason ? `  — ${r.reason}` : ''}`);
	for (const r of result.unclear) console.log(`  person ${r.query}  — ${r.reason}`);
}
