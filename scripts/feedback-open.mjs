/**
 * Unsolved bad reports: the work list for an AI fix round (geo-vocab-evolve).
 * Usage: npm run feedback:open   (runs after feedback:cases + feedback:replay)
 * Reads  test/fixtures/geo-canvas-feedback.{bad,replay,reviewed,cases}.json
 * Writes test/fixtures/geo-canvas-feedback.open.json
 * Also lists failing paraphrases (scripts/paraphrase-check.mjs), capped per run.
 * Open = a bad record that is not resolved, not judged false-report, and whose query is not a
 * passing case yet. `unclear` records are listed apart: a person decides them, never the AI.
 */
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import { queryKey } from '../helpers/geoCanvas/feedback.ts';
import { compare, readRows } from './paraphrase-check.mjs';

/** Failing paraphrases per run: enough for one fix round. */
export const PARAPHRASE_CAP = 20;

const dir = path.resolve('test/fixtures');
export const OUT = path.join(dir, 'geo-canvas-feedback.open.json');
const read = (n) => {
	const f = path.join(dir, `geo-canvas-feedback.${n}.json`);
	return existsSync(f) ? JSON.parse(readFileSync(f, 'utf8')) : [];
};

export function openReports({ bad, replay, reviewed, cases, paraphrases = [] }) {
	const now = new Map(replay.map((r) => [r.id, r]));
	const verdict = new Map(reviewed.map((r) => [r.id, r]));
	const caseOf = new Map(cases.map((c) => [queryKey(c.q), c]));
	/** Why the record's case fails on the last replay; [] = passes, null = no case or no replay. */
	const caseProblems = (r) => {
		const c = caseOf.get(queryKey(r.input.query));
		const row = now.get(r.id);
		return c && row ? compare(c, row.now, row.source) : null;
	};
	const open = [];
	const unclear = [];
	for (const r of bad) {
		const v = verdict.get(r.id);
		const problems = caseProblems(r);
		if (r.resolved || v?.verdict === 'false-report' || problems?.length === 0) continue;
		const row = {
			id: r.id,
			query: r.input.query,
			badVotes: r.badVotes,
			seen: r.output,
			now: now.get(r.id)?.now ?? null,
			changed: now.get(r.id)?.status === 'changed',
			verdict: v?.verdict ?? 'unreviewed',
			reason: v?.reason ?? r.labelNote ?? '',
			...(problems ? { caseProblems: problems } : {}),
		};
		(v?.verdict === 'unclear' ? unclear : open).push(row);
	}
	// Failing AI rephrasings of real reports, grouped by seed so a fix covers its family.
	const failing = paraphrases
		.filter((p) => p.status === 'fail')
		.sort((a, b) => String(a.seed).localeCompare(String(b.seed)))
		.slice(0, PARAPHRASE_CAP);
	for (const p of failing)
		open.push({
			id: `paraphrase:${p.q}`,
			query: p.q,
			source: 'paraphrase',
			seed: p.seed,
			expect: p.expect,
			verdict: 'paraphrase',
			reason: (p.problems || []).join('; '),
		});
	return { open, unclear };
}

if (import.meta.url === `file://${process.argv[1]}`) {
	const result = openReports({
		bad: read('bad'),
		replay: read('replay'),
		reviewed: read('reviewed'),
		cases: read('cases'),
		paraphrases: readRows(),
	});
	writeFileSync(OUT, JSON.stringify(result, null, '\t') + '\n');
	console.log(
		`${result.open.length} open, ${result.unclear.length} unclear (for a person) → ${OUT}`,
	);
	for (const r of result.open)
		console.log(`  open   ${r.query}${r.reason ? `  — ${r.reason}` : ''}`);
	for (const r of result.unclear) console.log(`  person ${r.query}  — ${r.reason}`);
}
