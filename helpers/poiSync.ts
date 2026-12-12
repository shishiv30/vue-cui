import { toCsv, guardCell } from './geoSync';

// Pure: no IO. scripts/sync-poi-anchors.mjs reads the local poi-service table (Overture places)
// and writes data/poi/<st>.csv: named anchors (employers, campuses, hospitals, airports, malls).

export const POI_COLUMNS = ['id', 'name', 'category', 'lat', 'lng', 'city', 'zip'] as const;

export type PoiRow = Record<(typeof POI_COLUMNS)[number], string>;

/** CSV text of the rows, header first, formula cells guarded (same as the school CSVs). */
export function poisToCsv(rows: PoiRow[]): string {
	const body = rows.map((r) => POI_COLUMNS.map((c) => guardCell(r[c] || '')));
	return toCsv([[...POI_COLUMNS], ...body]) + '\n';
}

/** Client anchor pack (GET /api/poi/pack/:state): rows are arrays in POI_COLUMNS order. */
export const POI_PACK_FORMAT = 1;

export function unpackPoiRows(rows: string[][]): PoiRow[] {
	return rows.map((r) => Object.fromEntries(POI_COLUMNS.map((c, i) => [c, r[i] || ''])) as PoiRow);
}
