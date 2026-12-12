/**
 * Step 3 of the boundary build: check built files in data-out/boundaries/out/.
 * 1. Structure: 500 random files parse, decode (the Map's own decoder) and stay in lat/lng range.
 * 2. Upstream: 8 keys per type, bbox within TOLERANCE of GEO_BOUNDARY_DOMAIN's copy.
 * Run: npx tsx scripts/boundaries/check.mjs
 */
import { readdirSync, readFileSync } from 'node:fs';
import dotenv from 'dotenv';
import { decodePolyline } from '../../client/src/components/mapPolyline.ts';
import { isBoundaryRings } from '../../helpers/geo.ts';

dotenv.config({ path: '.env.local' });

const OUT = 'data-out/boundaries/out';
const TOLERANCE = 0.05;

/** [minLat, minLng, maxLat, maxLng] over decoded rings. */
function bbox(rings) {
	const b = [Infinity, Infinity, -Infinity, -Infinity];
	for (const ring of rings) {
		for (const { lat, lng } of ring) {
			b[0] = Math.min(b[0], lat);
			b[1] = Math.min(b[1], lng);
			b[2] = Math.max(b[2], lat);
			b[3] = Math.max(b[3], lng);
		}
	}
	return b;
}

const typeOf = (key) => key.split('-')[0];
/** n random items (partial Fisher-Yates). */
function pick(arr, n) {
	const a = [...arr];
	for (let i = 0; i < Math.min(n, a.length); i++) {
		const j = i + Math.floor(Math.random() * (a.length - i));
		[a[i], a[j]] = [a[j], a[i]];
	}
	return a.slice(0, n);
}

const keys = readdirSync(OUT);
const perType = {};
for (const k of keys) {
	perType[typeOf(k)] = (perType[typeOf(k)] ?? 0) + 1;
}
console.log('files', keys.length, perType);

// 1. Structure
const problems = [];
for (const key of pick(keys, 500)) {
	try {
		const data = JSON.parse(readFileSync(`${OUT}/${key}`, 'utf8'));
		if (!isBoundaryRings(data)) {
			problems.push(`${key}: not string[]`);
			continue;
		}
		for (const s of data) {
			const ring = decodePolyline(s);
			if (ring.length < 3) {
				problems.push(`${key}: ring < 3 pts`);
			} else if (ring.some(({ lat, lng }) => Math.abs(lat) > 90 || Math.abs(lng) > 180)) {
				problems.push(`${key}: out of range`);
			}
		}
	} catch (e) {
		problems.push(`${key}: ${e.message}`);
	}
}
console.log('structure sample 500, problems:', problems.length, problems.slice(0, 10));

// 2. Upstream bbox compare
const domain = process.env.GEO_BOUNDARY_DOMAIN;
if (!domain) {
	console.log('GEO_BOUNDARY_DOMAIN not set, skip upstream compare');
} else {
	const byType = {};
	for (const k of keys) {
		(byType[typeOf(k)] ??= []).push(k);
	}
	const sample = Object.values(byType).flatMap((list) => pick(list, 8));
	const stats = {};
	const bad = [];
	for (const key of sample) {
		const t = typeOf(key);
		const s = (stats[t] ??= { n: 0, found: 0, match: 0 });
		s.n += 1;
		try {
			const res = await fetch(`${domain}/${key}`, { signal: AbortSignal.timeout(10000) });
			if (!res.ok) {
				bad.push(`${key}: upstream ${res.status}`);
				continue;
			}
			s.found += 1;
			const up = bbox((await res.json()).map(decodePolyline));
			const mine = bbox(JSON.parse(readFileSync(`${OUT}/${key}`, 'utf8')).map(decodePolyline));
			const diff = Math.max(...up.map((v, i) => Math.abs(v - mine[i])));
			if (diff <= TOLERANCE) {
				s.match += 1;
			} else {
				bad.push(`${key}: bbox diff ${diff.toFixed(3)}`);
			}
		} catch (e) {
			bad.push(`${key}: ${e.message}`);
		}
	}
	console.log('upstream compare (sample per type):', stats);
	console.log('mismatches:', bad);
}
