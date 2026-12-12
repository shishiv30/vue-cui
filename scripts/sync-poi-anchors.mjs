/**
 * Write data/poi/<st>.csv: named anchor POIs (POI_ANCHOR_TYPES) per state from the local
 * poi-service Postgres table (load it first with `npm run poi:sync`).
 * Usage: npm run sync:poi -- [--state TX]   Env: POI_DATABASE_URL (default postgres://localhost/poi).
 */
import fs from 'node:fs';
import path from 'node:path';
import pg from 'pg';
import { POI_ANCHOR_TYPES } from '../helpers/poiCategories.ts';
import { poisToCsv } from '../helpers/poiSync.ts';

const OUT = path.join(process.cwd(), 'data/poi');
const arg = process.argv.indexOf('--state');
const only = arg > 0 ? String(process.argv[arg + 1]).toUpperCase() : '';
const round = (v) => String(Math.round(Number(v) * 1e5) / 1e5);

const client = new pg.Client({
	connectionString: process.env.POI_DATABASE_URL || 'postgres://localhost/poi',
});
await client.connect();
const { rows } = await client.query(
	`SELECT id, name, category, lat, lng, city, left(zipcode, 5) AS zip,
	        substr(region, 4) AS state
	   FROM poi
	  WHERE category = ANY($1) AND name IS NOT NULL AND length(trim(name)) > 1
	    AND region ~ '^US-[A-Z]{2}$' AND ($2 = '' OR region = 'US-' || $2)
	  ORDER BY region, id`,
	[POI_ANCHOR_TYPES, only],
);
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
	});
}
fs.mkdirSync(OUT, { recursive: true });
for (const [state, list] of byState) {
	fs.writeFileSync(path.join(OUT, `${state.toLowerCase()}.csv`), poisToCsv(list));
}
console.log(`poi anchors: ${rows.length} rows, ${byState.size} states → ${OUT}`);
