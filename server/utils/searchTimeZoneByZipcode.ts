import { readFileSync } from 'fs';
import path from 'path';
import { CsvTable, readCell } from '../../helpers/geoSync.js';

const FILE = path.join(process.cwd(), 'data/csv/uszips.csv');
let byZip: Map<string, string> | null = null;

function searchZones() {
	if (!byZip) {
		byZip = new Map();
		try {
			const table = new CsvTable(readFileSync(FILE, 'utf8'));
			for (const row of table.rows) {
				const zone = readCell(table.get(row, 'timezone'));
				if (zone) byZip.set(readCell(table.get(row, 'zip')), zone);
			}
		} catch {
			// no zip table: every zone is unknown
		}
	}
	return byZip;
}

/** IANA zone of a US zipcode (`78701`, `78701-1234`, or a number); unknown → undefined. */
export function searchTimeZoneByZipcode(zipcode: unknown): string | undefined {
	let zip = String(zipcode ?? '').trim();
	// A number has lost its leading zeros.
	if (typeof zipcode === 'number') zip = zip.padStart(zip.length > 5 ? 9 : 5, '0');
	const key = /^\d{5}/.exec(zip)?.[0];
	return key ? searchZones().get(key) : undefined;
}
