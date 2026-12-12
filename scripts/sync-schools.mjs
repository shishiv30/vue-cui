// Syncs data/schools/<st>.csv. Default path: open data only, no SOA, no VPN:
//   1. nces-download  (npm run sync:nces)    NCES CCD + PSS + EDGE bulk files
//   2. nces-build     (npm run build:nces)   -> data/schools-nces/
//   3. merge:schools --refresh               NCES merged into our rows (ratings and SOA-only rows stay)
//   4. schools:idmap                         school ids for new schools, `id` column (helpers/schoolId.ts)
// --with-soa (one-time rating backfill, needs VPN): before step 3, fetch CCD (Urban API) + SOA
//   (SCHOOL_API_DOMAIN) for ratings, reviews and soa_id, merged by mergeSchools.
// SOA-only rows (private schools SOA had and NCES did not match) are kept, source 'soa-frozen'.
// Usage: npm run sync:schools -- [--state TX] [--with-soa] [--year 2023] [--concurrency 4] [--skip-download]
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import dotenv from 'dotenv';
import { CsvTable } from '../helpers/geoSync.ts';
import {
	fromCcd,
	fromSoa,
	mergeSchools,
	readSchoolCell,
	schoolsToCsv,
	SCHOOL_COLUMNS,
} from '../helpers/schoolSync.ts';

const root = process.cwd();
const args = process.argv.slice(2);
const arg = (name, def = '') => (args.includes(name) ? args[args.indexOf(name) + 1] : def);
const stateArg = arg('--state').toUpperCase();
const year = arg('--year', '2023');
const withSoa = args.includes('--with-soa');
const concurrency = Number(arg('--concurrency', '4'));
const outDir = path.join(root, 'data/schools');
const CCD = 'https://educationdata.urban.org/api/v1/schools/ccd/directory';

dotenv.config({ path: path.join(root, '.env.local') });
const soaDomain = (process.env.SCHOOL_API_DOMAIN || '').replace(/\/$/, '');
const soaKey = process.env.SOA_API_KEY || '';

const cities = new CsvTable(fs.readFileSync(path.join(root, 'data/csv/uscities.csv'), 'utf8'));
const allStates = [...new Set(cities.rows.map((r) => cities.get(r, 'state_id')))].sort();
const todo = stateArg ? [stateArg] : allStates;

// Log paths and statuses only: never the host or the key.
async function getJson(url, headers = {}, label = url, tries = 3) {
	for (let i = 1; ; i++) {
		try {
			const res = await fetch(url, { headers, signal: AbortSignal.timeout(120000) });
			if (res.status === 404) return null;
			if (!res.ok) throw new Error(`HTTP ${res.status}`);
			return await res.json();
		} catch (err) {
			if (i >= tries) throw new Error(`${err.message} ${label}`);
			await new Promise((r) => setTimeout(r, 1000 * i));
		}
	}
}

// usstates.csv has no FIPS column: a county FIPS of any city in the state starts with it.
function stateFips(st) {
	const c = cities.rows.find((r) => cities.get(r, 'state_id') === st);
	return c ? Number(cities.get(c, 'county_fips').padStart(5, '0').slice(0, 2)) : 0;
}

async function loadCcd(st) {
	const out = [];
	let url = `${CCD}/${year}/?fips=${stateFips(st)}`;
	while (url) {
		const page = await getJson(
			url,
			{ 'User-Agent': 'school-sync-script/1.0', Accept: 'application/json' },
			`ccd ${year} ${st}`,
		);
		for (const r of page?.results || []) {
			const row = fromCcd(r);
			if (row) out.push(row);
		}
		url = page?.next || '';
	}
	return out;
}

// All schools of one type in one area. area: 'cities' | 'zipcodes'.
async function areaSchools(area, areaId, type) {
	const out = [];
	for (let page = 1; ; page++) {
		const p = `/${area}/${areaId}/schools/sortable?page=${page}&size=50&type=${type}&sort=RATING&order=DESC`;
		const res = await getJson(soaDomain + p, { 'X-MData-Key': soaKey }, p);
		const list = res?.schools || [];
		out.push(...list);
		if (list.length < 50 || out.length >= (res.totalCount || 0)) return out;
	}
}

// Fetches every type of school in each area and adds it to `seen` (keyed by SOA id).
// Logs progress; a failed area is skipped and counted, not retried.
async function fetchAreas(st, area, ids, seen) {
	let done = 0;
	let failed = 0;
	const queue = [...ids];
	async function worker() {
		while (queue.length) {
			const id = queue.shift();
			try {
				for (const type of ['PUBLIC', 'CHARTER', 'PRIVATE']) {
					for (const s of await areaSchools(area, id, type)) seen.set(String(s.id), s);
				}
			} catch (err) {
				failed++;
				console.warn(`  soa skip ${area} ${id}: ${err.message}`);
			}
			if (++done % 50 === 0)
				console.log(`  soa ${st} ${done}/${ids.length} ${area}, ${seen.size} schools`);
		}
	}
	await Promise.all(Array.from({ length: concurrency }, worker));
	console.log(`  soa ${st} ${ids.length} ${area}, ${seen.size} schools, ${failed} failed`);
}

// SOA schools of a state. Cities first (one geo_city_id per city in uscities.csv). SOA splits
// some cities into several ids (Austin: 56860, 61347), so the zips of CCD schools still
// unmatched by NCES id are fetched too.
async function loadSoa(st, ccd) {
	const ids = cities.rows
		.filter((r) => cities.get(r, 'state_id') === st && cities.get(r, 'geo_city_id'))
		.map((r) => cities.get(r, 'geo_city_id'));
	const seen = new Map();
	await fetchAreas(st, 'cities', ids, seen);
	const found = new Set([...seen.values()].map((s) => String(s.ncesId || '')));
	const zips = [...new Set(ccd.filter((r) => !found.has(r.id) && r.zip).map((r) => r.zip))];
	await fetchAreas(st, 'zipcodes', zips, seen);
	return [...seen.values()].filter((s) => s.state === st).map(fromSoa);
}

function readPrevious(file) {
	if (!fs.existsSync(file)) return [];
	const t = new CsvTable(fs.readFileSync(file, 'utf8'));
	return t.rows.map((r) => {
		const row = Object.fromEntries(SCHOOL_COLUMNS.map((c) => [c, readSchoolCell(t.get(r, c))]));
		// `id` is the school id now; the sources below key rows by NCES id, or 'soa-<n>' without one.
		row.id = row.nces_id || `soa-${row.soa_id || row.id.replace(/^soa-/, '')}`;
		return row;
	});
}

function runStep(label, cmd, cmdArgs) {
	console.log(`== ${label}`);
	const res = spawnSync(cmd, cmdArgs, { stdio: 'inherit', cwd: root });
	if (res.status !== 0) throw new Error(`${label} failed (exit ${res.status})`);
}
const stateArgs = stateArg ? ['--state', stateArg] : [];
const tsx = (script, extra = []) => ['npx', ['tsx', `scripts/${script}`, ...extra]];

async function fetchSoaStage() {
	if (!soaDomain || !soaKey)
		throw new Error('--with-soa needs SCHOOL_API_DOMAIN and SOA_API_KEY in .env.local');
	fs.mkdirSync(outDir, { recursive: true });
	for (const st of todo) {
		const t0 = Date.now();
		const file = path.join(outDir, `${st.toLowerCase()}.csv`);
		const ccd = await loadCcd(st);
		const soa = await loadSoa(st, ccd);
		const previous = readPrevious(file);
		const rows = mergeSchools(ccd, soa, previous);
		// NCES merge columns (merge:schools) survive a re-sync.
		const prev = new Map(previous.map((p) => [p.id, p]));
		for (const r of rows) {
			const p = prev.get(r.id);
			if (p)
				for (const c of ['nces_status', 'locale', 'teachers', 'student_teacher_ratio']) r[c] = p[c];
		}
		fs.writeFileSync(file, schoolsToCsv(rows));
		const rated = rows.filter((r) => r.rating).length;
		const priv = rows.filter((r) => r.mode === 'private').length;
		console.log(
			`${st}: ${rows.length} schools (ccd ${ccd.length}, soa ${soa.length}, rated ${rated}, private ${priv}) ${((Date.now() - t0) / 1000).toFixed(0)}s → ${path.relative(root, file)}`,
		);
	}
}

if (withSoa) {
	await fetchSoaStage();
	console.log('SOA stage done (ids are NCES ids until the id map step below).');
}
if (!args.includes('--skip-download'))
	runStep('nces download', 'node', ['scripts/nces-download.mjs']);
runStep('nces build', ...tsx('nces-build.mjs', stateArgs));
runStep('merge', ...tsx('schools-merge.mjs', ['--refresh', ...stateArgs]));
runStep('id map', ...tsx('schools-idmap.mjs', stateArgs));
