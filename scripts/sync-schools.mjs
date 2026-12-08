// Builds data/schools/<st>.csv: every school of a state with location, level, mode, district, rating.
// Manual run. SOA part needs VPN; skip it with --no-soa (keeps the previous ratings).
// Usage: npm run sync:schools -- --state TX [--year 2023] [--no-soa] [--concurrency 4]
import fs from 'node:fs';
import path from 'node:path';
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
const noSoa = args.includes('--no-soa');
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

async function citySchools(cityId, type) {
	const out = [];
	for (let page = 1; ; page++) {
		const p = `/cities/${cityId}/schools/sortable?page=${page}&size=50&type=${type}&sort=RATING&order=DESC`;
		const res = await getJson(soaDomain + p, { 'X-MData-Key': soaKey }, p);
		const list = res?.schools || [];
		out.push(...list);
		if (list.length < 50 || out.length >= (res.totalCount || 0)) return out;
	}
}

async function loadSoa(st) {
	const ids = cities.rows
		.filter((r) => cities.get(r, 'state_id') === st && cities.get(r, 'geo_city_id'))
		.map((r) => cities.get(r, 'geo_city_id'));
	const seen = new Map();
	let done = 0;
	let failed = 0;
	const queue = [...ids];
	async function worker() {
		while (queue.length) {
			const id = queue.shift();
			try {
				for (const type of ['PUBLIC', 'CHARTER', 'PRIVATE']) {
					for (const s of await citySchools(id, type)) seen.set(String(s.id), s);
				}
			} catch (err) {
				failed++;
				console.warn(`  soa skip city ${id}: ${err.message}`);
			}
			if (++done % 50 === 0)
				console.log(`  soa ${st} ${done}/${ids.length} cities, ${seen.size} schools`);
		}
	}
	await Promise.all(Array.from({ length: concurrency }, worker));
	console.log(`  soa ${st} ${ids.length} cities, ${seen.size} schools, ${failed} failed`);
	return [...seen.values()].filter((s) => s.state === st).map(fromSoa);
}

function readPrevious(file) {
	if (!fs.existsSync(file)) return [];
	const t = new CsvTable(fs.readFileSync(file, 'utf8'));
	return t.rows.map((r) =>
		Object.fromEntries(SCHOOL_COLUMNS.map((c) => [c, readSchoolCell(t.get(r, c))])),
	);
}

const useSoa = !noSoa && soaDomain && soaKey;
if (!noSoa && !useSoa) console.warn('No SCHOOL_API_DOMAIN / SOA_API_KEY: CCD only.');
fs.mkdirSync(outDir, { recursive: true });

for (const st of todo) {
	const t0 = Date.now();
	const file = path.join(outDir, `${st.toLowerCase()}.csv`);
	const ccd = await loadCcd(st);
	const soa = useSoa ? await loadSoa(st) : [];
	const rows = mergeSchools(ccd, soa, readPrevious(file));
	fs.writeFileSync(file, schoolsToCsv(rows));
	const rated = rows.filter((r) => r.rating).length;
	const priv = rows.filter((r) => r.mode === 'private').length;
	console.log(
		`${st}: ${rows.length} schools (ccd ${ccd.length}, soa ${soa.length}, rated ${rated}, private ${priv}) ${((Date.now() - t0) / 1000).toFixed(0)}s → ${path.relative(root, file)}`,
	);
}
