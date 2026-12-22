/**
 * POI address coverage of data/poi/<st>.csv, in levels: street, near (a place within 250 m, see
 * sync-poi-anchors.mjs), city (only "City, ST ZIP"), none. Prints counts only, never the files.
 * Usage: npm run poi:address-check [-- --list 20]   (--list: first N rows with no street line)
 * Exit 1 when a row has nothing to show (no address, city or zip).
 */
import fs from 'node:fs';
import path from 'node:path';
import { CsvTable, readCell } from '../helpers/geoSync.ts';

const DIR = path.resolve('data/poi');
const at = process.argv.indexOf('--list');
const listMax = at > 0 ? Number(process.argv[at + 1]) || 20 : 0;
const count = { street: 0, near: 0, city: 0, none: 0 };
const samples = [];
for (const file of fs.readdirSync(DIR).filter((f) => /^[a-z]{2}\.csv$/.test(f))) {
	const table = new CsvTable(fs.readFileSync(path.join(DIR, file), 'utf8'));
	const cell = (r, c) => String(readCell(table.get(r, c)) ?? '').trim();
	for (const r of table.rows) {
		const address = cell(r, 'address');
		const level = address.startsWith('Near ')
			? 'near'
			: address
				? 'street'
				: cell(r, 'city') || cell(r, 'zip')
					? 'city'
					: 'none';
		count[level] += 1;
		if ((level === 'city' || level === 'none') && samples.length < listMax)
			samples.push(`${level} ${file.slice(0, 2)} ${cell(r, 'id')} ${cell(r, 'name')}`);
	}
}
const total = Object.values(count).reduce((a, b) => a + b, 0);
const pct = (n) => `${((n / total) * 100).toFixed(1)}%`;
console.log(
	`poi rows ${total}: street ${count.street} (${pct(count.street)}), near ${count.near} (${pct(count.near)}), city only ${count.city} (${pct(count.city)}), none ${count.none}`,
);
for (const s of samples) console.log(`  ${s}`);
process.exitCode = count.none ? 1 : 0;
