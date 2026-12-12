// Builds data/schools-nces/<st>.csv (SCHOOL_COLUMNS) and data/schools-nces/extra/<st>.csv
// (NCES_EXTRA_COLUMNS, keyed by nces_id) from the files that scripts/nces-download.mjs unpacked.
//   public:  CCD directory + EDGE public geocodes + CCD membership / staff / lunch
//   private: PSS public-use file + EDGE private geocodes
// Closed schools are kept (extra.status = closed). Mapping rules: helpers/ncesMap.ts.
// Usage: npm run build:nces [-- --state TX]
import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline';
import { parseCsv } from '../helpers/geoSync.ts';
import { schoolsToCsv } from '../helpers/schoolSync.ts';
import { parseDbf } from '../helpers/dbf.ts';
import {
	extraToCsv,
	fromNcesCcd,
	fromNcesPss,
	parseEdgePrivate,
	parseEdgePublicLine,
} from '../helpers/ncesMap.ts';

const root = process.cwd();
const rawDir = path.join(root, 'data/nces-raw');
const outDir = path.join(root, 'data/schools-nces');
const args = process.argv.slice(2);
const only = args.includes('--state') ? args[args.indexOf('--state') + 1].toUpperCase() : '';
const manifest = JSON.parse(fs.readFileSync(path.join(rawDir, 'manifest.json'), 'utf8'));
const src = (key) => {
	const s = manifest.sources[key];
	if (!s) return null;
	const dir = path.join(rawDir, s.dir);
	const f = fs.readdirSync(dir).find((n) => /\.(csv|txt|dbf)$/i.test(n));
	return f ? path.join(dir, f) : null;
};
const log = (msg) => console.log(`[nces-build] ${msg}`);

// Reads a (possibly large) CSV line by line; `fn` gets a record keyed by the header.
async function eachRecord(file, fn) {
	const rl = readline.createInterface({ input: fs.createReadStream(file, 'latin1') });
	let header = null;
	for await (const line of rl) {
		if (!line) continue;
		const cells = parseCsv(line)[0];
		if (!header) {
			header = cells.map((h) => h.replace(/^\uFEFF/, ''));
			continue;
		}
		fn(Object.fromEntries(header.map((h, i) => [h, cells[i] ?? ''])));
	}
}

// --- side tables, by nces id ---
const geo = new Map();
for await (const line of readline.createInterface({
	input: fs.createReadStream(src('edge_public'), 'latin1'),
})) {
	const e = parseEdgePublicLine(line);
	if (e) geo.set(e.id, e.geo);
}
log(`EDGE public ${geo.size}`);
const geoPriv = new Map();
for (const r of parseDbf(fs.readFileSync(src('edge_private')))) {
	const e = parseEdgePrivate(r);
	if (e) geoPriv.set(e.id, e.geo);
}
log(`EDGE private ${geoPriv.size}`);

const stats = new Map(); // ncesch -> { enrollment, teachers, free, reduced }
const stat = (id) => {
	if (!stats.has(id)) stats.set(id, {});
	return stats.get(id);
};
const membershipFile = src('ccd_membership');
if (membershipFile) {
	// Long file: one row per grade / race / sex. The row with TOTAL_INDICATOR
	// "Education Unit Total" and all categories "No Category Codes" is the school total.
	await eachRecord(membershipFile, (r) => {
		if (
			r.TOTAL_INDICATOR === 'Education Unit Total' &&
			r.GRADE === 'No Category Codes' &&
			r.RACE_ETHNICITY === 'No Category Codes' &&
			r.SEX === 'No Category Codes'
		)
			stat(r.NCESSCH).enrollment = Number(r.STUDENT_COUNT);
	});
}
const staffFile = src('ccd_staff');
if (staffFile) {
	await eachRecord(staffFile, (r) => {
		if (r.TOTAL_INDICATOR === 'Education Unit Total') stat(r.NCESSCH).teachers = Number(r.TEACHERS);
	});
}
const lunchFile = src('ccd_lunch');
if (lunchFile) {
	await eachRecord(lunchFile, (r) => {
		if (r.DATA_GROUP !== 'Free and Reduced-price Lunch Table') return;
		if (r.LUNCH_PROGRAM === 'Free lunch qualified') stat(r.NCESSCH).free = Number(r.STUDENT_COUNT);
		if (r.LUNCH_PROGRAM === 'Reduced-price lunch qualified')
			stat(r.NCESSCH).reduced = Number(r.STUDENT_COUNT);
	});
}
log(`CCD stats ${stats.size}`);

// School file (NSLP, virtual) by nces id; merged into the directory record.
const schoolFile = src('ccd_school');
const schoolExtra = new Map();
if (schoolFile)
	await eachRecord(schoolFile, (r) => {
		schoolExtra.set(r.NCESSCH, {
			NSLP_STATUS_TEXT: r.NSLP_STATUS_TEXT,
			VIRTUAL_TEXT: r.VIRTUAL_TEXT,
		});
	});

// --- map ---
const byState = new Map(); // ST -> { schools: [], extras: [] }
const bucket = (st) => {
	if (!byState.has(st)) byState.set(st, { schools: [], extras: [] });
	return byState.get(st);
};
const counts = { ccd: 0, ccdClosed: 0, pss: 0 };

await eachRecord(src('ccd_directory'), (r) => {
	const st = r.ST;
	if (only && st !== only) return;
	const { school, extra } = fromNcesCcd(
		{ ...r, ...schoolExtra.get(r.NCESSCH) },
		geo.get(r.NCESSCH),
		stats.get(r.NCESSCH),
	);
	const b = bucket(school.state || st);
	b.schools.push(school);
	b.extras.push(extra);
	counts.ccd++;
	if (extra.status === 'closed') counts.ccdClosed++;
});

await eachRecord(src('pss'), (r) => {
	if (only && r.PSTABB !== only) return;
	const { school, extra } = fromNcesPss(r, geoPriv.get(r.PPIN));
	const b = bucket(school.state || r.PSTABB);
	b.schools.push(school);
	b.extras.push(extra);
	counts.pss++;
});

fs.mkdirSync(path.join(outDir, 'extra'), { recursive: true });
for (const [st, b] of [...byState].sort()) {
	const file = st.toLowerCase();
	const idx = b.schools
		.map((_, i) => i)
		.sort((x, y) => b.schools[x].id.localeCompare(b.schools[y].id));
	fs.writeFileSync(path.join(outDir, `${file}.csv`), schoolsToCsv(idx.map((i) => b.schools[i])));
	fs.writeFileSync(
		path.join(outDir, 'extra', `${file}.csv`),
		extraToCsv(idx.map((i) => b.extras[i])),
	);
}
fs.writeFileSync(
	path.join(outDir, 'manifest.json'),
	JSON.stringify(
		{ built: new Date().toISOString().slice(0, 10), counts, sources: manifest.sources },
		null,
		2,
	) + '\n',
);
log(
	`states ${byState.size}, public ${counts.ccd} (closed ${counts.ccdClosed}), private ${counts.pss}`,
);
