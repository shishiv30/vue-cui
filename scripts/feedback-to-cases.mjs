/**
 * Geo canvas feedback JSONL → test fixtures (REQ-20261211-geo-canvas-feedback-training).
 * Usage: node scripts/feedback-to-cases.mjs [logs/geo-canvas-feedback]
 * good → test/fixtures/geo-canvas-feedback.good.json (replayed as regression tests)
 * bad  → test/fixtures/geo-canvas-feedback.bad.json (input for scripts/feedback-review.mjs)
 * Dedupe by input.query; the latest record wins. Admin labels (labels.jsonl) override the user
 * rating via applyLabels; each record also carries userRating, goodVotes and badVotes (same query).
 * Run with tsx: npx tsx scripts/feedback-to-cases.mjs
 */
import { readdirSync, readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import path from 'node:path';
import { applyLabels, queryKey } from '../helpers/geoCanvas/feedback.ts';
import { soa } from '../server/soa/index.ts';

const dir = path.resolve(process.argv[2] || 'logs/geo-canvas-feedback');
const out = path.resolve('test/fixtures');

export function parseLines(lines) {
	const out = [];
	for (const line of lines) {
		if (!line.trim()) continue;
		try {
			out.push(JSON.parse(line));
		} catch {
			// skip a torn line
		}
	}
	return out;
}

export function toCases(lines, labelLines = []) {
	const byQuery = new Map();
	// A vote on typed text that never ran (`searched: false`) has no query: replay its raw text.
	const records = parseLines(lines)
		.filter((r) => r?.v === 1 && (r.input?.query || r.input?.raw))
		.map((r) => (r.input.query ? r : { ...r, input: { ...r.input, query: r.input.raw } }))
		// Records saved before SOA-07 name filters in upstream words.
		.map((r) =>
			r.output
				? { ...r, output: { ...r.output, filters: soa.listing.fromSoaFilter(r.output.filters) } }
				: r,
		);
	const original = new Map(records.map((r) => [r.id, r.rating]));
	// "Won't fix" = sent by mistake: no vote, no bad record, no case.
	const labeled = applyLabels(records, parseLines(labelLines)).filter((r) => !r.wontfix);
	const votes = new Map();
	for (const r of labeled) {
		const key = queryKey(r.input.query);
		const v = votes.get(key) || { good: 0, bad: 0 };
		v[r.rating] += 1;
		votes.set(key, v);
	}
	for (const rec of labeled) {
		const key = queryKey(rec.input.query);
		const v = votes.get(key);
		const r = { ...rec, userRating: original.get(rec.id), goodVotes: v.good, badVotes: v.bad };
		const prev = byQuery.get(key);
		if (!prev || prev.ts <= r.ts) byQuery.set(key, r);
	}
	const all = [...byQuery.values()].sort((a, b) => a.ts.localeCompare(b.ts));
	return {
		good: all.filter((r) => r.rating === 'good'),
		bad: all.filter((r) => r.rating === 'bad'),
	};
}

if (import.meta.url === `file://${process.argv[1]}`) {
	const files = existsSync(dir)
		? readdirSync(dir)
				.filter((f) => /^\d{4}-\d{2}-\d{2}\.jsonl$/.test(f))
				.sort()
		: [];
	const lines = files.flatMap((f) => readFileSync(path.join(dir, f), 'utf8').split('\n'));
	const labelFile = path.join(dir, 'labels.jsonl');
	const labelLines = existsSync(labelFile) ? readFileSync(labelFile, 'utf8').split('\n') : [];
	const { good, bad } = toCases(lines, labelLines);
	mkdirSync(out, { recursive: true });
	writeFileSync(
		path.join(out, 'geo-canvas-feedback.good.json'),
		JSON.stringify(good, null, '\t') + '\n',
	);
	writeFileSync(
		path.join(out, 'geo-canvas-feedback.bad.json'),
		JSON.stringify(bad, null, '\t') + '\n',
	);
	console.log(`${files.length} files → ${good.length} good, ${bad.length} bad`);
}
