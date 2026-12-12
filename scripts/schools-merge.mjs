// Merges our schools (A, the frozen copy in data/schools-snapshot/) with the NCES build
// (data/schools-nces/) into data/schools/<st>.csv. Rules: mergeNces in helpers/schoolSync.ts.
// The first run copies data/schools/ to data/schools-snapshot/ (git-ignored). Later runs read A
// from the snapshot, so the merge can be repeated. After `npm run sync:schools`, run with
// --refresh to take the new data/schools/ as A.
// Usage: npm run merge:schools [-- --refresh] [--state TX] [--out <dir>]  (--out: write there, not data/schools)
import fs from 'node:fs';
import path from 'node:path';
import { CsvTable } from '../helpers/geoSync.ts';
import { SCHOOL_COLUMNS, mergeNces, readSchoolCell, schoolsToCsv } from '../helpers/schoolSync.ts';

const root = process.cwd();
const args = process.argv.slice(2);
const arg = (n, d = '') => (args.includes(n) ? args[args.indexOf(n) + 1] : d);
const outDir = path.resolve(root, arg('--out', 'data/schools'));
const snapDir = path.join(root, 'data/schools-snapshot');
const bDir = path.join(root, 'data/schools-nces');
const only = arg('--state').toLowerCase();

if (args.includes('--refresh') || !fs.existsSync(snapDir)) {
	fs.rmSync(snapDir, { recursive: true, force: true });
	fs.cpSync(path.join(root, 'data/schools'), snapDir, { recursive: true });
	console.log('snapshot of data/schools -> data/schools-snapshot');
}

const load = (file) => {
	if (!fs.existsSync(file)) return [];
	const t = new CsvTable(fs.readFileSync(file, 'utf8'));
	return t.rows.map((r) =>
		Object.fromEntries(SCHOOL_COLUMNS.map((c) => [c, readSchoolCell(t.get(r, c))])),
	);
};
const loadExtra = (st) => {
	const map = new Map();
	const file = path.join(bDir, 'extra', `${st}.csv`);
	if (!fs.existsSync(file)) return map;
	const t = new CsvTable(fs.readFileSync(file, 'utf8'));
	for (const r of t.rows)
		map.set(t.get(r, 'nces_id'), {
			status: t.get(r, 'status'),
			locale: t.get(r, 'locale'),
			teachers_fte: t.get(r, 'teachers_fte'),
			student_teacher_ratio: t.get(r, 'student_teacher_ratio'),
		});
	return map;
};

fs.mkdirSync(outDir, { recursive: true });
const total = { rows: 0, idDiffers: 0, noNcesId: 0 };
const sum = {};
for (const f of fs.readdirSync(snapDir).filter((f) => /^[a-z]{2}\.csv$/.test(f))) {
	const st = f.slice(0, 2);
	if (only && st !== only) continue;
	const { rows, stats } = mergeNces(load(path.join(snapDir, f)), load(path.join(bDir, f)), loadExtra(st));
	fs.writeFileSync(path.join(outDir, f), schoolsToCsv(rows));
	for (const [k, v] of Object.entries(stats)) sum[k] = (sum[k] || 0) + v;
	total.rows += rows.length;
	total.idDiffers += rows.filter((r) => r.nces_id && r.id !== r.nces_id).length;
	total.noNcesId += rows.filter((r) => !r.nces_id).length;
	console.log(`${st}: ${rows.length} rows, +${stats.added} new, ${stats.matched} matched`);
}
console.log(JSON.stringify({ ...total, ...sum }, null, 2));
