// Keeps the school id map data/schools-idmap/<st>.csv (nces_id, school_id, origin, first_seen) and
// writes the standard school id (7 digits: FIPS + sequence, see helpers/schoolId.ts) to the `id`
// column of data/schools/<st>.csv. The upstream value stays in `soa_id`.
// Rules: a map row never changes and its id is never reused (a school NCES drops stays in the map).
//   nces_id in the map            -> its school_id
//   else the row has a soa_id     -> soa_id, origin soa
//   else                          -> mint FIPS(state of the row) + (max sequence + 1), origin minted,
//                                    new schools in nces_id order
//   no nces_id (SOA-only row)     -> soa_id, else the number of 'soa-<n>'; source becomes soa-frozen
// Every id must be 7 digits and unique US-wide, or nothing is written.
// Usage: npm run schools:idmap [-- --state TX] [--dry-run]
import fs from 'node:fs';
import path from 'node:path';
import { CsvTable, toCsv } from '../helpers/geoSync.ts';
import { SCHOOL_COLUMNS, readSchoolCell, schoolsToCsv } from '../helpers/schoolSync.ts';
import { SCHOOL_ID_PATTERN, formatSchoolId, seqOf, stateFips } from '../helpers/schoolId.ts';

const root = process.cwd();
const args = process.argv.slice(2);
const arg = (n, d = '') => (args.includes(n) ? args[args.indexOf(n) + 1] : d);
const only = arg('--state').toLowerCase();
const dryRun = args.includes('--dry-run');
const schoolsDir = path.join(root, 'data/schools');
const mapDir = path.join(root, 'data/schools-idmap');
const MAP_COLUMNS = ['nces_id', 'school_id', 'origin', 'first_seen'];
const today = new Date().toISOString().slice(0, 10);

const readTable = (file) => new CsvTable(fs.readFileSync(file, 'utf8'));
const states = fs
	.readdirSync(schoolsDir)
	.filter((f) => /^[a-z]{2}\.csv$/.test(f))
	.map((f) => f.slice(0, 2))
	.sort();
const selected = new Set(only ? [only] : states);
if (only && !states.includes(only)) throw new Error(`no data/schools/${only}.csv`);

// Load: rows and map of every state (ids of all states are needed for max sequence and uniqueness).
const rowsBy = new Map();
const mapBy = new Map(); // st -> Map(nces_id -> { school_id, origin, first_seen })
for (const st of states) {
	const t = readTable(path.join(schoolsDir, `${st}.csv`));
	rowsBy.set(
		st,
		t.rows.map((r) =>
			Object.fromEntries(SCHOOL_COLUMNS.map((c) => [c, readSchoolCell(t.get(r, c))])),
		),
	);
	const m = new Map();
	const mf = path.join(mapDir, `${st}.csv`);
	if (fs.existsSync(mf)) {
		const mt = readTable(mf);
		for (const r of mt.rows)
			m.set(
				mt.get(r, 'nces_id'),
				Object.fromEntries(MAP_COLUMNS.slice(1).map((c) => [c, mt.get(r, c)])),
			);
	}
	mapBy.set(st, m);
}

// Phase A: resolve every id that needs no minting. Highest sequence per FIPS from everything known.
const maxSeq = new Map(); // fips -> number
const bump = (id) => {
	if (!SCHOOL_ID_PATTERN.test(id)) return;
	const fips = id.slice(0, 2);
	maxSeq.set(fips, Math.max(maxSeq.get(fips) || 0, seqOf(id, fips)));
};
const stat = {};
const toMint = []; // { st, row }
const newMap = new Map(); // st -> Map of new entries
for (const st of states) {
	const rows = rowsBy.get(st);
	const m = mapBy.get(st);
	for (const e of m.values()) bump(e.school_id);
	if (!selected.has(st)) {
		for (const r of rows) bump(r.id);
		continue;
	}
	const s = (stat[st] = {
		rows: rows.length,
		fromMap: 0,
		fromSoa: 0,
		soaOnly: 0,
		minted: 0,
		mapConflict: 0,
		closed: 0,
		removed: 0,
		dupNces: 0,
	});
	newMap.set(st, new Map());
	const seen = new Set();
	// Several rows can share one nces_id: the one the map points to owns the map row (else the
	// first). The others keep their own id (soa_id) and get no map row.
	const primary = new Map();
	for (const r of rows) {
		const known = m.get(r.nces_id);
		const cur = primary.get(r.nces_id);
		const owns = known && (r.id === known.school_id || r.soa_id === known.school_id);
		if (
			r.nces_id &&
			(!cur || (owns && !(cur.id === known.school_id || cur.soa_id === known.school_id)))
		)
			primary.set(r.nces_id, r);
	}
	for (const r of rows) {
		if (r.nces_status === 'closed') s.closed++;
		if (!r.nces_id) {
			r.id = r.soa_id || r.id.replace(/^soa-/, '');
			if (r.source === 'soa') r.source = 'soa-frozen';
			s.soaOnly++;
			bump(r.id);
			continue;
		}
		seen.add(r.nces_id);
		const known = m.get(r.nces_id);
		const isPrimary = primary.get(r.nces_id) === r;
		if (!isPrimary) s.dupNces++;
		if (known && isPrimary) {
			if (r.soa_id && r.soa_id !== known.school_id) s.mapConflict++;
			r.id = known.school_id;
			s.fromMap++;
		} else if (r.soa_id) {
			r.id = r.soa_id;
			if (isPrimary)
				newMap.get(st).set(r.nces_id, { school_id: r.id, origin: 'soa', first_seen: today });
			s.fromSoa++;
			bump(r.id);
		} else toMint.push({ st, row: r, mapIt: isPrimary });
	}
	for (const nces of m.keys()) if (!seen.has(nces)) s.removed++;
}

// Phase B: mint, new schools in nces_id order per state.
toMint.sort((a, b) => a.st.localeCompare(b.st) || a.row.nces_id.localeCompare(b.row.nces_id));
for (const { st, row, mapIt } of toMint) {
	const fips = stateFips(row.state || st);
	if (!fips) throw new Error(`no FIPS for state "${row.state}" (${row.nces_id})`);
	const seq = (maxSeq.get(fips) || 0) + 1;
	maxSeq.set(fips, seq);
	row.id = formatSchoolId(fips, seq);
	if (mapIt)
		newMap.get(st).set(row.nces_id, { school_id: row.id, origin: 'minted', first_seen: today });
	stat[st].minted++;
}

// Check: 7 digits for every written row, unique US-wide.
const owner = new Map();
const problems = [];
for (const st of states) {
	for (const r of rowsBy.get(st)) {
		if (selected.has(st) && !SCHOOL_ID_PATTERN.test(r.id))
			problems.push(`${st} not 7 digits: ${r.id}`);
		const prev = owner.get(r.id);
		if (prev) problems.push(`collision ${r.id}: ${prev} and ${st}/${r.nces_id || r.name}`);
		else owner.set(r.id, `${st}/${r.nces_id || r.name}`);
	}
}
for (const st of selected) {
	const ids = new Map();
	for (const [nces, e] of [...mapBy.get(st), ...newMap.get(st)]) {
		if (ids.has(e.school_id))
			problems.push(`map ${st}: ${e.school_id} twice (${ids.get(e.school_id)}, ${nces})`);
		ids.set(e.school_id, nces);
	}
}
const collisions = problems.filter((p) => p.startsWith('collision') || p.startsWith('map')).length;
if (problems.length) {
	console.error(problems.slice(0, 20).join('\n'));
	console.error(`${problems.length} problems, nothing written`);
	process.exit(1);
}

if (!dryRun) {
	fs.mkdirSync(mapDir, { recursive: true });
	for (const st of selected) {
		const m = new Map([...mapBy.get(st), ...newMap.get(st)]);
		const body = [...m].map(([nces, e]) => [nces, e.school_id, e.origin, e.first_seen]);
		fs.writeFileSync(path.join(mapDir, `${st}.csv`), toCsv([MAP_COLUMNS, ...body]) + '\n');
		fs.writeFileSync(path.join(schoolsDir, `${st}.csv`), schoolsToCsv(rowsBy.get(st)));
	}
}

for (const [st, s] of Object.entries(stat)) console.log(st, JSON.stringify(s));
const sum = Object.values(stat).reduce((a, s) => {
	for (const [k, v] of Object.entries(s)) a[k] = (a[k] || 0) + v;
	return a;
}, {});
console.log(JSON.stringify({ ...sum, collisions, dryRun }, null, 2));
