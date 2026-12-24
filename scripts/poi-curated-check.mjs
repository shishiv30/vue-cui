/**
 * Check data/poi-curated/employers.csv: researched offices of popular employers (top-priority
 * anchors, merged into data/poi/<st>.csv by `npm run sync:poi`). Each row: a known employer, a
 * unique `curated:` id, a source URL, and a lat/lng ≤ 30 km from its own city (or else from the
 * nearest city, which must be in its state: a downtown office by a state line has a nearer city
 * across it).
 * Usage: node --import tsx scripts/poi-curated-check.mjs   Exit 1 on any bad row.
 */
import { readFileSync } from 'node:fs';
import { initialGeoData, getGeoData } from '../data/index.js';
import {
	buildGeoPacks,
	unpackGeoRows,
	buildGeoIndex,
	searchNearestGeoByPoint,
	searchGeoByText,
} from '../helpers/geoQuery.ts';
import { geoDistance } from '../helpers/geo.ts';
import { CsvTable, readCell } from '../helpers/geoSync.ts';
import { POI_EMPLOYERS } from '../helpers/poiCategories.ts';

export const CURATED_FILE = 'data/poi-curated/employers.csv';

await initialGeoData();
const index = buildGeoIndex(
	Object.entries(buildGeoPacks(getGeoData())).flatMap(([s, r]) => unpackGeoRows(s, r)),
);
const table = new CsvTable(readFileSync(CURATED_FILE, 'utf8'));
const ids = new Set();
const bad = [];
for (const r of table.rows) {
	const get = (c) => String(readCell(table.get(r, c)) ?? '');
	const [id, employer, state, source] = ['id', 'employer', 'state', 'source'].map(get);
	const lat = Number(get('lat'));
	const lng = Number(get('lng'));
	const why = [];
	if (!/^curated:/.test(id) || ids.has(id)) why.push('id');
	ids.add(id);
	if (!POI_EMPLOYERS[employer]) why.push('employer');
	if (!/^https?:\/\//.test(source)) why.push('source');
	// 0.27 degrees: about 30 km
	const own = searchGeoByText(index, `${get('city')} ${state}`);
	if (own?.state !== state || geoDistance({ lat, lng }, own) > 0.27) {
		const near = searchNearestGeoByPoint(index, lat, lng);
		if (!near || near.state !== state)
			why.push(`state (nearest ${near?.city.name} ${near?.state})`);
		else if (geoDistance({ lat, lng }, near.city) > 0.27) why.push('far from any city');
	}
	if (why.length) bad.push(`${id} ${get('name')}: ${why.join(', ')}`);
}
console.log(`curated: ${table.rows.length} rows, ${bad.length} bad`);
if (bad.length) {
	console.log(bad.join('\n'));
	process.exit(1);
}
