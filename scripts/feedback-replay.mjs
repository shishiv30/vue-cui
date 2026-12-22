/**
 * Replay feedback records on the current parser (REQ-20261211-geo-canvas-feedback-training).
 * Usage: npx tsx scripts/feedback-replay.mjs
 * Reads  test/fixtures/geo-canvas-feedback.{good,bad}.json (from feedback-to-cases.mjs).
 * Writes test/fixtures/geo-canvas-feedback.replay.json: { id, query, rating, status, source, now }.
 * Same inputs as the canvas: NLP tags (winkNLP), and places a query does not type come from the
 * same lookups (`runtimePlace.ts`).
 * status "same" = current output equals the stored one; "changed" = the parser moved since the
 * report (a bad record that changed may already be fixed).
 */
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import { loadIndex, loadLookups, replayQuery } from '../server/geoCanvas/replay.ts';

const dir = path.resolve('test/fixtures');
const OUT = path.join(dir, 'geo-canvas-feedback.replay.json');

export async function replayRecords(records, index, lookups = loadLookups(index)) {
	const out = [];
	for (const r of records) {
		const { now, source } = await replayQuery(r.input.query, index, lookups, r.input.near);
		const status = JSON.stringify(now) === JSON.stringify(r.output) ? 'same' : 'changed';
		out.push({ id: r.id, query: r.input.query, rating: r.rating, status, source, now });
	}
	return out;
}

if (import.meta.url === `file://${process.argv[1]}`) {
	const read = (n) => {
		const f = path.join(dir, `geo-canvas-feedback.${n}.json`);
		return existsSync(f) ? JSON.parse(readFileSync(f, 'utf8')) : [];
	};
	const rows = await replayRecords([...read('good'), ...read('bad')], await loadIndex());
	writeFileSync(OUT, JSON.stringify(rows, null, '\t') + '\n');
	const changed = rows.filter((r) => r.status === 'changed');
	console.log(`${rows.length} replayed, ${changed.length} changed`);
	for (const r of changed) console.log(`  ${r.rating} ${r.id} [${r.source}] ${r.query}`);
}
