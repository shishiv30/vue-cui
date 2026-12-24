import { readdirSync, readFileSync } from 'fs';
import path from 'path';
import { CsvTable, readCell } from '../../helpers/geoSync.js';
import { SCHOOL_COLUMNS, type SchoolRow } from '../../helpers/schoolSync.js';
import { akaById, parseEnrich } from '../../helpers/enrichSchema.js';
import { readEnrichText } from './enrichText.js';
import { logStep } from './requestLog.js';

const ROOT = path.join(process.cwd(), 'data/schools');
const byState = new Map<string, SchoolRow[]>();
let byId: Map<string, SchoolRow> | null = null;

/** Rows of one state pack (`data/schools/<st>.csv`), loaded once; unknown state → []. */
export function searchSchoolsByState(state: string): SchoolRow[] {
	const st = String(state || '').toLowerCase();
	if (!/^[a-z]{2}$/.test(st)) return [];
	let rows = byState.get(st);
	if (!rows) {
		try {
			const table = new CsvTable(readFileSync(path.join(ROOT, `${st}.csv`), 'utf8'));
			// Sidecar aliases (data/schools-enrich, scripts/enrich.mjs), when there are any.
			const aka = akaById(parseEnrich(readEnrichText('school', st)));
			rows = table.rows.map((r) => {
				const row = Object.fromEntries(
					SCHOOL_COLUMNS.map((c) => [c, readCell(table.get(r, c))]),
				) as SchoolRow;
				const a = aka.get(row.id);
				return a ? { ...row, aka: a } : row;
			});
		} catch {
			rows = []; // state not synced
		}
		byState.set(st, rows);
		logStep('school.rows.load', { state: st, rows: rows.length });
	}
	return rows;
}

let all: SchoolRow[] | null = null;
/** 1° grid cells → rows, so a point lookup scans a few cells, not the country. */
let grid: Map<string, SchoolRow[]> | null = null;
const cellKey = (lat: number, lng: number) => `${Math.floor(lat)},${Math.floor(lng)}`;

/** The states that have a pack. */
export const searchSchoolStates = () =>
	readdirSync(ROOT)
		.filter((f) => /^[a-z]{2}\.csv$/.test(f))
		.map((f) => f.slice(0, 2));

/** Every state pack, loaded once on first use (a point search does not know its state). */
export function allSchoolRows(): SchoolRow[] {
	all ||= searchSchoolStates().flatMap(searchSchoolsByState);
	return all;
}

/** Rows in the 3×3 one-degree cells around a point (covers any box under ~0.5°). */
export function searchSchoolsByPoint(lat: number, lng: number): SchoolRow[] {
	if (!grid) {
		grid = new Map();
		for (const r of allSchoolRows()) {
			const key = cellKey(Number(r.lat), Number(r.lng));
			(grid.get(key) || grid.set(key, []).get(key)!).push(r);
		}
	}
	const out: SchoolRow[] = [];
	for (const dLat of [-1, 0, 1])
		for (const dLng of [-1, 0, 1]) out.push(...(grid.get(cellKey(lat + dLat, lng + dLng)) || []));
	return out;
}

/** One school by id, in the old `/baseInfo` shape (no boundaryId), or null. */
export function searchSchoolById(schoolId: unknown, state?: string) {
	const id = String(schoolId ?? '');
	let r = state ? searchSchoolsByState(state).find((s) => s.id === id) : undefined;
	if (!r) {
		if (!byId) byId = new Map(allSchoolRows().map((s) => [s.id, s]));
		r = byId.get(id);
	}
	if (!r) return null;
	return {
		id: r.id,
		name: r.name,
		state: r.state,
		level: r.level,
		type: r.mode,
		districtName: r.district_name,
		rating: Number(r.rating) || 0,
		location: { lat: Number(r.lat), lon: Number(r.lng) },
	};
}
