/**
 * One boundary from disk: `{dir}/{key}`, else the state shapes kept in the repo
 * (data/boundaries/states.json, written by scripts/boundaries/build-tiger.mjs from Census files).
 */
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { isBoundaryRings } from '../../helpers/geo.js';
import { decodePolylines } from '../../helpers/polyline.js';
import type { StateBoundaryRow } from '../../helpers/stateBoundary.js';

let bundled: Promise<Record<string, string[]>> | null = null;

function getBundledStates() {
	bundled ||= readFile(path.join(process.cwd(), 'data/boundaries/states.json'), 'utf8')
		.then((text) => JSON.parse(text))
		.catch((err) => {
			console.warn(`[geo-boundary] no bundled state shapes: ${err.code || err.message}`);
			return {};
		});
	return bundled;
}

export async function searchBundledBoundaryByKey(key: string): Promise<string[] | null> {
	return (await getBundledStates())[key] || null;
}

export async function searchFileBoundaryByKey(dir: string, key: string): Promise<string[] | null> {
	try {
		const raw = JSON.parse(await readFile(path.join(dir, key), 'utf8'));
		if (isBoundaryRings(raw)) return raw;
	} catch {
		// not in this folder
	}
	return searchBundledBoundaryByKey(key);
}

/**
 * Every state, DC and territory with its shape: the geo data's states plus those only the repo's
 * file names (name = code, center of the shape). `searchRings` gets `state-xx`.
 */
export async function searchStateBoundaryRows(
	states: any[],
	searchRings: (key: string) => Promise<string[] | null>,
): Promise<StateBoundaryRow[]> {
	const codes = new Set<string>([
		...states.map((item) => String(item.state)),
		...Object.keys(await getBundledStates()).map((key) => key.slice(6).toUpperCase()),
	]);
	const rows = await Promise.all(
		[...codes].map(async (state) => {
			const code = state.toLowerCase();
			const rings = await searchRings(`state-${code}`);
			if (!rings) return null;
			const item = states.find((s) => s.state === state);
			if (item) {
				const { name, path: itemPath, lat, lng, population } = item;
				return { state, name, path: itemPath, lat, lng, population, rings };
			}
			const points = decodePolylines(rings).flat();
			const mean = (key: 'lat' | 'lng') =>
				points.reduce((sum, p) => sum + p[key], 0) / points.length;
			return {
				state,
				name: state,
				path: code,
				lat: mean('lat'),
				lng: mean('lng'),
				population: 0,
				rings,
			};
		}),
	);
	return rows.filter(Boolean) as StateBoundaryRow[];
}
