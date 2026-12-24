/**
 * Build state, county, city and zipcode boundary files from the Census zips (fetch-tiger.mjs).
 *
 * Output: data-out/boundaries/out/{key}, a JSON string[] of Google encoded polylines (outer rings
 * only), the file the server reads first (server/utils/geoBoundary.ts). Keys come from
 * getBoundaryKey; keys the route rejects (BOUNDARY_KEY_RE) are reported, not written.
 * Files are overwritten in place, never wiped, so crawled neighborhood files stay.
 * The state shapes are also written as one file in the repo, data/boundaries/states.json
 * (key -> rings): the server's fallback without GEO_BOUNDARY_DIR files.
 * Needs `unzip` and the mapshaper devDependency. Run: npx tsx scripts/boundaries/build-tiger.mjs
 * Report: data-out/boundaries/build-report.json (counts, misses, duplicates).
 */
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { BOUNDARY_KEY_RE, getBoundaryKey, geoType } from '../../helpers/geo.ts';

const ROOT = 'data-out/boundaries';
const RAW = `${ROOT}/raw`;
const WORK = `${ROOT}/work`;
// Another folder to compare before touching the one the server reads.
const OUT = process.env.BOUNDARY_OUT || `${ROOT}/out`;
const SIMPLIFY = '5%';
// States keep more detail: at 5% the Florida Keys and other coasts fall outside their state.
const STATE_SIMPLIFY = '20%';
const BUNDLE = process.env.BOUNDARY_OUT ? `${OUT}.states.json` : 'data/boundaries/states.json';
const MAPSHAPER = 'node_modules/.bin/mapshaper';

const SOURCES = {
	state: 'cb_2024_us_state_500k',
	county: 'cb_2024_us_county_500k',
	place: 'cb_2024_us_place_500k',
	zcta: 'cb_2020_us_zcta520_500k',
};

/** Unzip + mapshaper: shapefile to simplified WGS84 GeoJSON in work dir. */
function toGeoJson(name, simplify) {
	const dir = `${WORK}/${name}`;
	const json = `${WORK}/${name}-${parseInt(simplify, 10)}.json`;
	if (existsSync(json)) {
		return json;
	}
	mkdirSync(dir, { recursive: true });
	execFileSync('unzip', ['-oq', `${RAW}/${name}.zip`, '-d', dir]);
	execFileSync(
		MAPSHAPER,
		[
			'-i',
			`${dir}/${name}.shp`,
			'encoding=utf8',
			'-proj',
			'wgs84',
			'-simplify',
			simplify,
			'keep-shapes',
			'-o',
			json,
			'format=geojson',
			'precision=0.00001',
		],
		{ stdio: 'inherit', maxBuffer: 1 << 28 },
	);
	return json;
}

const load = (name, simplify = SIMPLIFY) =>
	JSON.parse(readFileSync(toGeoJson(name, simplify), 'utf8')).features;

/** Outer rings (closing point dropped) of a Polygon or MultiPolygon geometry. */
function outerRings(geometry) {
	if (!geometry) {
		return [];
	}
	const polys = geometry.type === 'Polygon' ? [geometry.coordinates] : geometry.coordinates;
	return polys.map((poly) => poly[0].slice(0, -1)).filter((ring) => ring.length >= 3);
}

/** Google polyline (precision 5) of [lng, lat] points, written lat first. */
function encodeRing(ring) {
	let out = '';
	let pLat = 0;
	let pLng = 0;
	const put = (delta) => {
		let v = delta < 0 ? ~(delta << 1) : delta << 1;
		while (v >= 32) {
			out += String.fromCharCode((32 | (v & 31)) + 63);
			v >>= 5;
		}
		out += String.fromCharCode(v + 63);
	};
	for (const [lng, lat] of ring) {
		const la = Math.round(lat * 1e5);
		const ln = Math.round(lng * 1e5);
		put(la - pLat);
		put(ln - pLng);
		pLat = la;
		pLng = ln;
	}
	return out;
}

const encodeGeometry = (geometry) => outerRings(geometry).map(encodeRing);

function ringArea(ring) {
	let a = 0;
	for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
		a += ring[j][0] * ring[i][1] - ring[i][0] * ring[j][1];
	}
	return a / 2;
}

function ringCentroid(ring) {
	const a = ringArea(ring);
	if (!a) {
		return ring[0];
	}
	let x = 0;
	let y = 0;
	for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
		const f = ring[j][0] * ring[i][1] - ring[i][0] * ring[j][1];
		x += (ring[j][0] + ring[i][0]) * f;
		y += (ring[j][1] + ring[i][1]) * f;
	}
	return [x / (6 * a), y / (6 * a)];
}

function inRing([x, y], ring) {
	let inside = false;
	for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
		const [xi, yi] = ring[i];
		const [xj, yj] = ring[j];
		if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) {
			inside = !inside;
		}
	}
	return inside;
}

const bboxOf = (rings) => {
	const b = [Infinity, Infinity, -Infinity, -Infinity];
	for (const ring of rings) {
		for (const [x, y] of ring) {
			b[0] = Math.min(b[0], x);
			b[1] = Math.min(b[1], y);
			b[2] = Math.max(b[2], x);
			b[3] = Math.max(b[3], y);
		}
	}
	return b;
};

const report = {
	counts: { state: 0, county: 0, city: 0, zipcode: 0 },
	badKeys: 0,
	misses: [],
	duplicates: [],
	simplify: SIMPLIFY,
};
const written = new Set();
const bundle = {};

/** Write one file; first key wins. Returns true when written. */
function write(key, geometry, type) {
	if (!key || !BOUNDARY_KEY_RE.test(key)) {
		report.badKeys += 1;
		report.misses.push({ type, key, reason: key ? 'key fails BOUNDARY_KEY_RE' : 'no key' });
		return false;
	}
	if (written.has(key)) {
		report.duplicates.push({ type, key });
		return false;
	}
	const rings = encodeGeometry(geometry);
	if (!rings.length) {
		report.misses.push({ type, key, reason: 'no rings' });
		return false;
	}
	written.add(key);
	writeFileSync(`${OUT}/${key}`, JSON.stringify(rings));
	if (type === 'state') bundle[key] = rings;
	report.counts[type] += 1;
	return true;
}

mkdirSync(OUT, { recursive: true });
mkdirSync(WORK, { recursive: true });

// States
const stateByFips = new Map();
for (const f of load(SOURCES.state, STATE_SIMPLIFY)) {
	const { STATEFP, STUSPS } = f.properties;
	stateByFips.set(STATEFP, STUSPS.toLowerCase());
	write(getBoundaryKey({ type: geoType.state, state: STUSPS }), f.geometry, 'state');
}

// Counties (kept in memory for place lookup)
const countiesByState = new Map();
for (const f of load(SOURCES.county)) {
	const state = stateByFips.get(f.properties.STATEFP);
	const name = f.properties.NAMELSAD;
	const key = getBoundaryKey({ type: geoType.county, state, county: name });
	if (write(key, f.geometry, 'county')) {
		const rings = outerRings(f.geometry);
		const list = countiesByState.get(state) ?? [];
		list.push({ name, rings, bbox: bboxOf(rings) });
		countiesByState.set(state, list);
	}
}

function searchCountyByPoint(state, point) {
	for (const c of countiesByState.get(state) ?? []) {
		const [x, y] = point;
		if (x < c.bbox[0] || x > c.bbox[2] || y < c.bbox[1] || y > c.bbox[3]) {
			continue;
		}
		if (c.rings.some((r) => inRing(point, r))) {
			return c;
		}
	}
	return null;
}

// Places (cities): county from centroid, falling back to vertices
for (const f of load(SOURCES.place)) {
	const state = stateByFips.get(f.properties.STATEFP);
	const rings = outerRings(f.geometry);
	if (!rings.length) {
		continue;
	}
	const areas = rings.map((r) => Math.abs(ringArea(r)));
	const biggest = rings[areas.indexOf(Math.max(...areas))];
	let county = searchCountyByPoint(state, ringCentroid(biggest));
	for (
		let i = 0;
		!county && i < biggest.length;
		i += Math.max(1, Math.floor(biggest.length / 20))
	) {
		county = searchCountyByPoint(state, biggest[i]);
	}
	if (!county) {
		report.misses.push({ type: 'city', name: f.properties.NAME, state, reason: 'no county' });
		continue;
	}
	const key = getBoundaryKey({
		type: geoType.city,
		state,
		county: county.name,
		city: f.properties.NAME,
	});
	write(key, f.geometry, 'city');
}

// ZIP codes
for (const f of load(SOURCES.zcta)) {
	const zip = f.properties.ZCTA5CE20 || f.properties.GEOID20;
	write(
		getBoundaryKey({ type: geoType.zipcode, state: 'zz', zipcode: zip }),
		f.geometry,
		'zipcode',
	);
}

mkdirSync(path.dirname(BUNDLE), { recursive: true });
writeFileSync(
	BUNDLE,
	`${JSON.stringify(Object.fromEntries(Object.entries(bundle).sort()), null, '\t')}\n`,
);
report.misses = report.misses.slice(0, 200);
report.duplicates = report.duplicates.slice(0, 200);
const REPORT = process.env.BOUNDARY_OUT ? `${OUT}.report.json` : `${ROOT}/build-report.json`;
writeFileSync(REPORT, JSON.stringify(report, null, '\t'));
console.log(
	JSON.stringify(report.counts),
	`badKeys=${report.badKeys}`,
	`misses=${report.misses.length}`,
	`dups=${report.duplicates.length}`,
);
console.log(`Deploy: copy ${OUT} to the server and set GEO_BOUNDARY_DIR to that folder.`);
