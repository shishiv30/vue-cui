import { readdirSync, readFileSync } from 'fs';
import path from 'path';
import { CsvTable, readCell } from '../../helpers/geoSync.js';
import { POI_COLUMNS, type PoiRow } from '../../helpers/poiSync.js';
import { akaById, parseEnrich } from '../../helpers/enrichSchema.js';
import { logStep } from '../controllers/realestate.js';

export type StatePoiRow = PoiRow & { state: string };

let rows: StatePoiRow[] | null = null;
let byId: Map<string, StatePoiRow> | null = null;

/** Every row of the state POI packs (`data/poi/*.csv`) with its `state`, loaded once. */
export function allPoiRows(): StatePoiRow[] {
	if (rows) return rows;
	const root = path.join(process.cwd(), 'data/poi');
	rows = readdirSync(root)
		.filter((f) => f.endsWith('.csv'))
		.flatMap((f) => {
			const table = new CsvTable(readFileSync(path.join(root, f), 'utf8'));
			const state = f.slice(0, 2).toUpperCase();
			// Sidecar aliases (data/poi-enrich, scripts/enrich.mjs), when there are any.
			let aka = new Map<string, string>();
			try {
				aka = akaById(parseEnrich(readFileSync(path.join(root, '../poi-enrich', f), 'utf8')));
			} catch {
				// no sidecar for this state yet
			}
			return table.rows.map(
				(r) =>
					({
						...Object.fromEntries(POI_COLUMNS.map((c) => [c, readCell(table.get(r, c))])),
						state,
						aka: aka.get(readCell(table.get(r, 'id'))) || '',
					}) as StatePoiRow,
			);
		});
	logStep('poi.rows.load', { rows: rows.length });
	return rows;
}

/** One POI pack row by its id (`?poi[]=<id>` on the search page), or null. */
export function poiById(id: string): StatePoiRow | null {
	if (!byId) byId = new Map(allPoiRows().map((r) => [String(r.id), r]));
	return byId.get(id) ?? null;
}
