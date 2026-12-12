// Diffs our schools (A: data/schools/<st>.csv) against the NCES build (B: data/schools-nces/<st>.csv).
// Join by nces_id; A rows without nces_id fall back to normalized name + zip.
// Options: --a-dir <dir> (A instead of data/schools), --out <dir>.
// Output: data/schools-diff/<st>.json (every diff, both values and ids) and summary.md.
// Diff rules: helpers/schoolDiff.ts. Usage: npm run diff:schools [-- --state TX]
import fs from 'node:fs';
import path from 'node:path';
import { CsvTable } from '../helpers/geoSync.ts';
import { SCHOOL_COLUMNS, readSchoolCell } from '../helpers/schoolSync.ts';
import { DIFF_TYPES, diffPair, nameZipKey } from '../helpers/schoolDiff.ts';

const root = process.cwd();
const args_ = (n, d) => {
	const a = process.argv.slice(2);
	return a.includes(n) ? a[a.indexOf(n) + 1] : d;
};
const aDir = path.resolve(root, args_('--a-dir', 'data/schools'));
const bDir = path.join(root, 'data/schools-nces');
const outDir = path.resolve(root, args_('--out', 'data/schools-diff'));
const args = process.argv.slice(2);
const only = args.includes('--state') ? args[args.indexOf('--state') + 1].toLowerCase() : '';

function load(file) {
	if (!fs.existsSync(file)) return [];
	const t = new CsvTable(fs.readFileSync(file, 'utf8'));
	return t.rows.map((r) =>
		Object.fromEntries(SCHOOL_COLUMNS.map((c) => [c, readSchoolCell(t.get(r, c))])),
	);
}
function loadStatus(st) {
	const file = path.join(bDir, 'extra', `${st}.csv`);
	const map = new Map();
	if (!fs.existsSync(file)) return map;
	const t = new CsvTable(fs.readFileSync(file, 'utf8'));
	for (const r of t.rows) map.set(t.get(r, 'nces_id'), t.get(r, 'status'));
	return map;
}

const states = [
	...new Set(
		[...fs.readdirSync(aDir), ...fs.readdirSync(bDir)]
			.filter((f) => f.endsWith('.csv'))
			.map((f) => f.slice(0, -4)),
	),
]
	.filter((s) => !only || s === only)
	.sort();

fs.mkdirSync(outDir, { recursive: true });
const summary = {}; // st -> { counts, rows }
for (const st of states) {
	const A = load(path.join(aDir, `${st}.csv`));
	const B = load(path.join(bDir, `${st}.csv`));
	const status = loadStatus(st);
	const byId = new Map(B.map((b) => [b.nces_id, b]));
	const byKey = new Map();
	for (const b of B) byKey.set(nameZipKey(b), b);
	const used = new Set();
	const diffs = [];
	let fallback = 0;
	for (const a of A) {
		let b = a.nces_id ? byId.get(a.nces_id) : null;
		if (!b && !a.nces_id) {
			const c = byKey.get(nameZipKey(a));
			if (c && !used.has(c.id)) {
				b = c;
				fallback++;
			}
		}
		if (!b) {
			diffs.push({
				type: 'only_in_ours',
				nces_id: a.nces_id,
				a_id: a.id,
				b_id: '',
				a: { name: a.name, city: a.city, zip: a.zip, mode: a.mode, source: a.source },
				b: {},
			});
			continue;
		}
		used.add(b.id);
		diffs.push(...diffPair(a, b, status.get(b.id) || 'open'));
	}
	for (const b of B) {
		if (used.has(b.id) || (status.get(b.id) || 'open') !== 'open') continue;
		diffs.push({
			type: 'only_in_nces',
			nces_id: b.nces_id,
			a_id: '',
			b_id: b.id,
			a: {},
			b: { name: b.name, city: b.city, zip: b.zip, mode: b.mode, source: b.source },
		});
	}
	const counts = Object.fromEntries(DIFF_TYPES.map((t) => [t, 0]));
	for (const d of diffs) counts[d.type]++;
	const rows = {
		a: A.length,
		a_private: A.filter((r) => r.mode === 'private').length,
		b: B.length,
		b_public: B.filter((r) => r.source === 'nces-ccd').length,
		b_private: B.filter((r) => r.source === 'nces-pss').length,
		matched: used.size,
		fallback_matched: fallback,
	};
	summary[st] = { counts, rows };
	fs.writeFileSync(
		path.join(outDir, `${st}.json`),
		JSON.stringify({ state: st.toUpperCase(), rows, counts, diffs }) + '\n',
	);
	console.log(`${st} A=${A.length} B=${B.length} matched=${used.size} diffs=${diffs.length}`);
}

const sum = (f) => Object.values(summary).reduce((n, s) => n + f(s), 0);
const lines = [
	'# School diff: ours (A) vs NCES (B)',
	'',
	'## Diffs per state',
	'',
	`| state | ${DIFF_TYPES.join(' | ')} |`,
	`| --- | ${DIFF_TYPES.map(() => '---:').join(' | ')} |`,
	...Object.entries(summary).map(
		([st, s]) => `| ${st} | ${DIFF_TYPES.map((t) => s.counts[t]).join(' | ')} |`,
	),
	`| **total** | ${DIFF_TYPES.map((t) => `**${sum((s) => s.counts[t])}**`).join(' | ')} |`,
	'',
	'## Rows',
	'',
	'| state | A | A private | B | B public | B private | matched | name+zip matched |',
	'| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |',
	...Object.entries(summary).map(
		([st, { rows: r }]) =>
			`| ${st} | ${r.a} | ${r.a_private} | ${r.b} | ${r.b_public} | ${r.b_private} | ${r.matched} | ${r.fallback_matched} |`,
	),
	`| **total** | ${sum((s) => s.rows.a)} | ${sum((s) => s.rows.a_private)} | ${sum((s) => s.rows.b)} | ${sum((s) => s.rows.b_public)} | ${sum((s) => s.rows.b_private)} | ${sum((s) => s.rows.matched)} | ${sum((s) => s.rows.fallback_matched)} |`,
	'',
];
fs.writeFileSync(path.join(outDir, 'summary.md'), lines.join('\n'));
console.log('wrote data/schools-diff/summary.md');
