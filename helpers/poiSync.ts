import { toCsv, guardCell, unpackRows } from './geoSync';

// Pure: no IO. scripts/sync-poi-anchors.mjs reads the local poi-service table (Overture places)
// and writes data/poi/<st>.csv: named anchors (employers, campuses, hospitals, airports, malls).

/** `address`: the street line ("1 Apple Park Way"); server and pins only, not in the client pack. */
export const POI_COLUMNS = [
	'id',
	'name',
	'category',
	'lat',
	'lng',
	'city',
	'zip',
	'address',
] as const;

/** `aka`: pipe-joined aliases from the sidecar (data/poi-enrich), packs only. */
export type PoiRow = Record<(typeof POI_COLUMNS)[number], string> & { aka?: string };

/** Pack columns (client anchor search): no address, keep the download small; plus the sidecar `aka`. */
export const POI_PACK_COLUMNS = [...POI_COLUMNS.filter((c) => c !== 'address'), 'aka'] as const;

/** CSV text of the rows, header first, formula cells guarded (same as the school CSVs). */
export function poisToCsv(rows: PoiRow[]): string {
	const body = rows.map((r) => POI_COLUMNS.map((c) => guardCell(r[c] || '')));
	return toCsv([[...POI_COLUMNS], ...body]) + '\n';
}

/** Client anchor pack (GET /api/poi/pack/:state): rows are arrays in POI_PACK_COLUMNS order. */
export const POI_PACK_FORMAT = 2;

export function unpackPoiRows(rows: string[][]): PoiRow[] {
	return unpackRows(POI_PACK_COLUMNS, rows) as PoiRow[];
}
