/**
 * Replay feedback records on the current parser (REQ-20261211-geo-canvas-feedback-training).
 * Usage: npx tsx scripts/feedback-replay.mjs
 * Reads  test/fixtures/geo-canvas-feedback.{good,bad}.json (from feedback-to-cases.mjs).
 * Writes test/fixtures/geo-canvas-feedback.replay.json: { id, query, rating, status, now }.
 * status "same" = current output equals the stored one; "changed" = the parser moved since the
 * report (a bad record that changed may already be fixed).
 */
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import { extractQuery } from '../helpers/geoCanvas/extract.ts';
import { toFeedbackOutput } from '../helpers/geoCanvas/feedback.ts';

const dir = path.resolve('test/fixtures');
const OUT = path.join(dir, 'geo-canvas-feedback.replay.json');

export async function loadIndex() {
	const { initialGeoData, getGeoData } = await import('../data/index.js');
	const { buildGeoPacks, unpackGeoRows, buildGeoIndex } = await import('../helpers/geoQuery.ts');
	await initialGeoData();
	const packs = buildGeoPacks(getGeoData());
	return buildGeoIndex(Object.entries(packs).flatMap(([s, rows]) => unpackGeoRows(s, rows)));
}

export function replayRecords(records, index) {
	return records.map((r) => {
		const now = toFeedbackOutput(extractQuery(r.input.query, null, index));
		const status = JSON.stringify(now) === JSON.stringify(r.output) ? 'same' : 'changed';
		return { id: r.id, query: r.input.query, rating: r.rating, status, now };
	});
}

if (import.meta.url === `file://${process.argv[1]}`) {
	const read = (n) => {
		const f = path.join(dir, `geo-canvas-feedback.${n}.json`);
		return existsSync(f) ? JSON.parse(readFileSync(f, 'utf8')) : [];
	};
	const rows = replayRecords([...read('good'), ...read('bad')], await loadIndex());
	writeFileSync(OUT, JSON.stringify(rows, null, '\t') + '\n');
	const changed = rows.filter((r) => r.status === 'changed');
	console.log(`${rows.length} replayed, ${changed.length} changed`);
	for (const r of changed) console.log(`  ${r.rating} ${r.id} ${r.query}`);
}
