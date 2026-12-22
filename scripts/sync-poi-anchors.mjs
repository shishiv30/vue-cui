/**
 * Write data/poi/<st>.csv: named anchor POIs (POI_ANCHOR_TYPES) per state from the local
 * poi-service Postgres table (load it first with `npm run poi:sync`).
 * Usage: npm run sync:poi -- [--state TX]   Env: POI_DATABASE_URL (default postgres://localhost/poi).
 */
import fs from 'node:fs';
import path from 'node:path';
import pg from 'pg';
import { CsvTable, readCell } from '../helpers/geoSync.ts';
import { POI_ANCHOR_TYPES, POI_ANCHOR_ALIASES, POI_EMPLOYERS } from '../helpers/poiCategories.ts';
import { poisToCsv } from '../helpers/poiSync.ts';

const OUT = path.join(process.cwd(), 'data/poi');
const arg = process.argv.indexOf('--state');
const only = arg > 0 ? String(process.argv[arg + 1]).toUpperCase() : '';
// Popular anchors outside the anchor types ("Jet Propulsion Laboratory" is a museum row).
const ALIAS_PREFIXES = [...new Set(Object.values(POI_ANCHOR_ALIASES))]
	.filter((t) => t.includes(' ') || t === 'googleplex')
	.map((t) => `${t.replace(/[%_]/g, '')}%`);
// Campus-like types only: a bank brand must not pull in every branch and ATM.
const ALIAS_TYPES = [
	'government_office',
	'community_and_government',
	'campus_building',
	'museum',
	'park',
	'research_institute',
	'health_care',
	'landmark_and_historical_building',
];
// Employer offices Overture files elsewhere; the name must be the employer (+ inc / hq / " - site").
const EMPLOYER_TYPES = [
	...ALIAS_TYPES,
	'software_development',
	'manufacturer',
	'electronic_equipment_supplier',
	'laboratory_testing',
	'professional_service',
	'arts_and_entertainment',
	'media_news_company',
	'financial_service',
	'telecommunications_company',
	'automotive_manufacturer',
	'aerospace_company',
	'engineering_services',
	'business_management_services',
];
const esc = (t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const EMPLOYER_NAME = `^(?:${Object.keys(POI_EMPLOYERS).map(esc).join('|')})(?:,? (?:inc|corp|corporation|hq|headquarters|campus)\\.?)?(?: [-–|].*)?$`;
const round = (v) => String(Math.round(Number(v) * 1e5) / 1e5);

const client = new pg.Client({
	connectionString: process.env.POI_DATABASE_URL || 'postgres://localhost/poi',
});
await client.connect();
const { rows } = await client.query(
	`SELECT id, name, category, lat, lng, city, left(zipcode, 5) AS zip, trim(address) AS address,
	        substr(region, 4) AS state
	   FROM poi
	  WHERE (category = ANY($1) OR (category = ANY($4) AND lower(name) LIKE ANY($3))
	         OR (category = ANY($5) AND lower(name) ~ $6))
	    AND name IS NOT NULL AND length(trim(name)) > 1
	    AND name ~ '[A-Za-z]'
	    AND region ~ '^US-[A-Z]{2}$' AND ($2 = '' OR region = 'US-' || $2)
	  ORDER BY region, id`,
	[POI_ANCHOR_TYPES, only, ALIAS_PREFIXES, ALIAS_TYPES, EMPLOYER_TYPES, EMPLOYER_NAME],
);
// No street address in the source (airports, bases, stadiums, big campuses): the nearest addressed
// place within NEAR_ADDRESS_M stands in, marked "Near …" as it is approximate.
const NEAR_ADDRESS_M = 250;
const noAddress = rows.filter((r) => !r.address).map((r) => r.id);
const near = await client.query(
	`SELECT p.id, (SELECT 'Near ' || trim(q.address) FROM poi q
	                WHERE q.address IS NOT NULL AND trim(q.address) <> '' AND q.id <> p.id
	                  AND ST_DWithin(q.geom, p.geom, $2)
	                ORDER BY q.geom <-> p.geom LIMIT 1) AS address
	   FROM poi p WHERE p.id = ANY($1)`,
	[noAddress, NEAR_ADDRESS_M],
);
const nearById = new Map(near.rows.filter((r) => r.address).map((r) => [r.id, r.address]));
for (const r of rows) if (!r.address) r.address = nearById.get(r.id) || '';
console.log(
	`poi address: ${noAddress.length} without, ${nearById.size} filled from a place nearby`,
);
// No city either (remote airfields, bases): the nearest place's city and zip, so a pin always
// shows where it is.
const NEAR_CITY_M = 30_000;
const noCity = rows.filter((r) => !r.city).map((r) => r.id);
const cities = await client.query(
	`SELECT p.id, c.city, c.zip FROM poi p
	   CROSS JOIN LATERAL (SELECT q.city, left(q.zipcode, 5) AS zip FROM poi q
	                        WHERE q.city IS NOT NULL AND trim(q.city) <> ''
	                          AND ST_DWithin(q.geom, p.geom, $2)
	                        ORDER BY q.geom <-> p.geom LIMIT 1) c
	  WHERE p.id = ANY($1)`,
	[noCity, NEAR_CITY_M],
);
const cityById = new Map(cities.rows.map((c) => [c.id, c]));
for (const r of rows) {
	const c = !r.city && cityById.get(r.id);
	if (!c) continue;
	r.city = c.city;
	r.zip ||= c.zip || '';
}
console.log(`poi city: ${noCity.length} without, ${cityById.size} filled from a place nearby`);
await client.end();

const byState = new Map();
for (const r of rows) {
	if (!byState.has(r.state)) byState.set(r.state, []);
	byState.get(r.state).push({
		id: r.id,
		name: String(r.name).trim(),
		category: r.category,
		lat: round(r.lat),
		lng: round(r.lng),
		city: r.city || '',
		zip: r.zip || '',
		address: r.address || '',
	});
}
// Researched offices (data/poi-curated/employers.csv, checked by poi-curated-check.mjs) go first;
// an Overture row of the same employer name within ~300 m is the same site and is dropped.
const curated = new CsvTable(fs.readFileSync('data/poi-curated/employers.csv', 'utf8'));
const lower = (s) => s.toLowerCase();
for (const r of curated.rows) {
	const get = (c) => String(readCell(curated.get(r, c)) ?? '');
	const state = get('state');
	if (only && state !== only) continue;
	const row = Object.fromEntries(
		['id', 'name', 'category', 'lat', 'lng', 'city', 'zip', 'address'].map((c) => [c, get(c)]),
	);
	const employer = lower(get('employer'));
	const list = byState.get(state) || [];
	const dup = (o) =>
		lower(o.name).startsWith(employer) &&
		Math.abs(o.lat - row.lat) < 0.003 &&
		Math.abs(o.lng - row.lng) < 0.004;
	byState.set(state, [row, ...list.filter((o) => !dup(o))]);
}
fs.mkdirSync(OUT, { recursive: true });
for (const [state, list] of byState) {
	fs.writeFileSync(path.join(OUT, `${state.toLowerCase()}.csv`), poisToCsv(list));
}
console.log(`poi anchors: ${rows.length} rows, ${byState.size} states → ${OUT}`);
