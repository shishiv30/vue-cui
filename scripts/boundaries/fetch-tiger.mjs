/**
 * Step 1 of the boundary build: download the Census cartographic boundary zips (public domain)
 * into data-out/boundaries/raw/, skipping files already there. Next: build-tiger.mjs.
 * Run: node scripts/boundaries/fetch-tiger.mjs
 */
import { createWriteStream, existsSync, mkdirSync, renameSync } from 'node:fs';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { CENSUS_FILES } from '../lib/endpoints.mjs';

const RAW_DIR = 'data-out/boundaries/raw';
const BASE = `${CENSUS_FILES}/geo/tiger`;

// ZCTA is published for 2020 only (zcta520); the others come from 2024. Folder = GENZ{year}.
const FILES = [
	'cb_2024_us_state_500k',
	'cb_2024_us_county_500k',
	'cb_2024_us_place_500k',
	'cb_2020_us_zcta520_500k',
];

mkdirSync(RAW_DIR, { recursive: true });
for (const name of FILES) {
	const target = `${RAW_DIR}/${name}.zip`;
	if (existsSync(target)) {
		console.log(`skip ${name}`);
		continue;
	}
	const url = `${BASE}/GENZ${name.slice(3, 7)}/shp/${name}.zip`;
	const res = await fetch(url);
	if (!res.ok) {
		throw new Error(`${url} -> ${res.status}`);
	}
	await pipeline(Readable.fromWeb(res.body), createWriteStream(`${target}.part`));
	renameSync(`${target}.part`, target);
	console.log(`downloaded ${name}`);
}
