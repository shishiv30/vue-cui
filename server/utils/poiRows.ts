import { readdirSync, readFileSync } from 'fs';
import path from 'path';
import { CsvTable, readCell } from '../../helpers/geoSync.js';
import { POI_COLUMNS, type PoiRow } from '../../helpers/poiSync.js';
import { akaById, parseEnrich } from '../../helpers/enrichSchema.js';
import { readEnrichText } from './enrichText.js';
import { logStep } from './requestLog.js';

export type StatePoiRow = PoiRow & { state: string };

const ROOT = path.join(process.cwd(), 'data/poi');
const byFile = new Map<string, StatePoiRow[]>();
let rows: StatePoiRow[] | null = null;
let byId: Map<string, StatePoiRow> | null = null;

export const searchPoiFiles = () => readdirSync(ROOT).filter((f) => f.endsWith('.csv'));

/** Rows of one state pack with its `state`, loaded once. */
export function searchPoisByFile(file: string): StatePoiRow[] {
	let found = byFile.get(file);
	if (!found) {
		const table = new CsvTable(readFileSync(path.join(ROOT, file), 'utf8'));
		const state = file.slice(0, 2).toUpperCase();
		// Sidecar aliases (data/poi-enrich, scripts/enrich.mjs), when there are any.
		const aka = akaById(parseEnrich(readEnrichText('poi', state)));
		found = table.rows.map(
			(r) =>
				({
					...Object.fromEntries(POI_COLUMNS.map((c) => [c, readCell(table.get(r, c))])),
					state,
					aka: aka.get(readCell(table.get(r, 'id'))) || '',
				}) as StatePoiRow,
		);
		byFile.set(file, found);
	}
	return found;
}

/** Every row of the state POI packs (`data/poi/*.csv`), loaded once. */
export function allPoiRows(): StatePoiRow[] {
	if (rows) return rows;
	rows = searchPoiFiles().flatMap(searchPoisByFile);
	logStep('poi.rows.load', { rows: rows.length });
	return rows;
}

/** One POI pack row by its id (`?poi[]=<id>` on the search page), or null. */
export function searchPoiById(id: string): StatePoiRow | null {
	if (!byId) byId = new Map(allPoiRows().map((r) => [String(r.id), r]));
	return byId.get(id) ?? null;
}
