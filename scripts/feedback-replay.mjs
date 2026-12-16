/**
 * Replay feedback records on the current parser (REQ-20261211-geo-canvas-feedback-training).
 * Usage: npx tsx scripts/feedback-replay.mjs
 * Reads  test/fixtures/geo-canvas-feedback.{good,bad}.json (from feedback-to-cases.mjs).
 * Writes test/fixtures/geo-canvas-feedback.replay.json: { id, query, rating, status, source, now }.
 * Places a query does not type come from the same lookups as the canvas (`runtimePlace.ts`).
 * status "same" = current output equals the stored one; "changed" = the parser moved since the
 * report (a bad record that changed may already be fixed).
 */
import { readFileSync, writeFileSync, existsSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { extractQuery } from '../helpers/geoCanvas/extract.ts';
import { toFeedbackOutput } from '../helpers/geoCanvas/feedback.ts';
import { addRuntimePlace } from '../helpers/geoCanvas/runtimePlace.ts';
import { findGeoAnchor } from '../helpers/geoQuery.ts';
import { matchSchoolName } from '../helpers/schoolSearch.ts';
import { SCHOOL_COLUMNS, unpackSchoolRows } from '../helpers/schoolSync.ts';
import { POI_COLUMNS } from '../helpers/poiSync.ts';
import { nearestAnchorSite } from '../helpers/poiSearch.ts';
import { CsvTable, readCell } from '../helpers/geoSync.ts';

const dir = path.resolve('test/fixtures');
const OUT = path.join(dir, 'geo-canvas-feedback.replay.json');

export async function loadIndex() {
	const { initialGeoData, getGeoData } = await import('../data/index.js');
	const { buildGeoPacks, unpackGeoRows, buildGeoIndex } = await import('../helpers/geoQuery.ts');
	await initialGeoData();
	const packs = buildGeoPacks(getGeoData());
	return buildGeoIndex(Object.entries(packs).flatMap(([s, rows]) => unpackGeoRows(s, rows)));
}

/** Rows of every state CSV in `dir`, as arrays in `columns` order, plus `state`. */
function csvRows(dir, columns) {
	const root = path.resolve(dir);
	if (!existsSync(root)) return [];
	return readdirSync(root)
		.filter((f) => /^[a-z]{2}\.csv$/.test(f))
		.flatMap((f) => {
			const table = new CsvTable(readFileSync(path.join(root, f), 'utf8'));
			const state = f.slice(0, 2).toUpperCase();
			return table.rows.map((r) => ({
				cells: columns.map((c) => readCell(table.get(r, c))),
				state,
			}));
		});
}

/**
 * The canvas place lookups on local data (data/schools, data/poi). No user location: records do
 * not keep it, so `anchor` / `user` places can differ from what the user saw.
 */
export function loadLookups(index) {
	let schools;
	let pois;
	const findGeo = (text) => findGeoAnchor(index, text);
	return {
		findGeo,
		async findSchool(q) {
			schools ??= unpackSchoolRows(csvRows('data/schools', SCHOOL_COLUMNS).map((r) => r.cells));
			return matchSchoolName(schools, q)[0];
		},
		async anchorPlace(name, near) {
			pois ??= csvRows('data/poi', POI_COLUMNS).map((r) => ({
				...Object.fromEntries(POI_COLUMNS.map((c, i) => [c, r.cells[i]])),
				state: r.state,
			}));
			const row = nearestAnchorSite(pois, name, near ?? undefined);
			return row ? findGeo(`${row.city} ${row.state}`) : null;
		},
		async locate() {
			return null;
		},
	};
}

/** Current output of one query, with the runtime place the canvas adds, and its source. */
export async function replayQuery(query, index, lookups) {
	const result = extractQuery(query, null, index);
	const source = await addRuntimePlace(result, query, null, lookups);
	return { now: toFeedbackOutput(result), source };
}

export async function replayRecords(records, index, lookups = loadLookups(index)) {
	const out = [];
	for (const r of records) {
		const { now, source } = await replayQuery(r.input.query, index, lookups);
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
