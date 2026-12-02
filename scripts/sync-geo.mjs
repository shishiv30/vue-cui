// Adds upstream geo ids to data/csv/*.csv. Manual, needs VPN. Rules: docs/geo-data.md.
// Usage: npm run sync:geo -- [--state TX] [--dry-run] [--force]
import fs from 'node:fs';
import path from 'node:path';
import dotenv from 'dotenv';
import { CsvTable, syncState } from '../helpers/geoSync.ts';

const root = process.cwd();
const csvDir = path.join(root, 'data/csv');
const reportFile = path.join(root, 'data/geo-sync-report.json');
const args = process.argv.slice(2);
const dryRun = args.includes('--dry-run');
const force = args.includes('--force');
const stateArg = args.includes('--state') ? args[args.indexOf('--state') + 1] : '';

dotenv.config({ path: path.join(root, '.env.local') });
const domain = (process.env.GEOAREA_API_DOMAIN || '').replace(/\/$/, '');
const key = process.env.SOA_API_KEY || '';
if (!domain || !key) {
	console.error('Set GEOAREA_API_DOMAIN and SOA_API_KEY in .env.local');
	process.exit(1);
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Log paths and statuses only: never the host or the key.
async function getJson(urlPath, retry = true) {
	await sleep(300);
	try {
		const res = await fetch(domain + urlPath, {
			headers: { 'X-MData-Key': key },
			signal: AbortSignal.timeout(60000),
		});
		if (res.status >= 500 && retry) return getJson(urlPath, false);
		if (!res.ok) throw new Error(`HTTP ${res.status} ${urlPath}`);
		return await res.json();
	} catch (err) {
		if (retry && !String(err.message).startsWith('HTTP')) return getJson(urlPath, false);
		throw new Error(
			String(err.message).startsWith('HTTP') ? err.message : `request failed ${urlPath}`,
		);
	}
}

const files = {
	cities: 'uscities',
	counties: 'uscounties',
	zips: 'uszips',
	nbhds: 'usneighborhoods',
};
const tables = {};
for (const [k, name] of Object.entries(files)) {
	tables[k] = new CsvTable(fs.readFileSync(path.join(csvDir, `${name}.csv`), 'utf8'));
}

const allStates = [
	...new Set(tables.cities.rows.map((r) => tables.cities.get(r, 'state_id'))),
].sort();
const states = stateArg ? [stateArg.toUpperCase()] : allStates;
const report = fs.existsSync(reportFile) ? JSON.parse(fs.readFileSync(reportFile, 'utf8')) : {};

for (const st of states) {
	if (!allStates.includes(st)) {
		console.error(`${st}: unknown state`);
		continue;
	}
	const done = tables.cities.inState(st).some((r) => tables.cities.get(r, 'geo_city_id'));
	if (done && !force) {
		console.log(`${st}: already synced, skipped (use --force)`);
		continue;
	}
	try {
		report[st] = await syncState(st, tables, getJson, console.log);
		const { city, county, zip, nbhd } = report[st];
		const pct = (l) => (l.local ? ((100 * l.matched) / l.local).toFixed(1) : '-');
		const show = (l) => `${l.matched}/${l.local}`;
		console.log(
			`${st}: city ${show(city)} county ${show(county)} zip ${show(zip)} nbhd ${show(nbhd)}`,
		);
		console.log(
			`${st} %: city ${pct(city)} county ${pct(county)} zip ${pct(zip)} nbhd ${pct(nbhd)}`,
		);
	} catch (err) {
		console.error(`${st}: failed, kept as is (${err.message})`);
	}
}

if (dryRun) {
	console.log('dry run: nothing written');
} else {
	for (const [k, name] of Object.entries(files)) {
		fs.writeFileSync(path.join(csvDir, `${name}.csv`), tables[k].toString());
	}
	const sorted = Object.fromEntries(
		Object.keys(report)
			.sort()
			.map((s) => [s, report[s]]),
	);
	fs.writeFileSync(reportFile, JSON.stringify(sorted, null, '\t') + '\n');
}
