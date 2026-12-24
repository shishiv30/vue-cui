import { decodePolylines } from './polyline';

/**
 * Which US state contains a lat/lng: point-in-polygon over state rings, box-filtered first.
 * Pure, so server and client share it. Browser cache + sync lookup: client/src/utils/stateBoundary.ts.
 */
export type StateInfo = {
	/** Code, e.g. `CA`. */
	state: string;
	name: string;
	/** Geo path, e.g. `ca`. */
	path: string;
	/** State center. */
	lat: number;
	lng: number;
	population: number;
};

export type StateBoundaryRow = StateInfo & { rings: string[] };

type Ring = { lat: number; lng: number }[];
export type StateIndexEntry = {
	info: StateInfo;
	rings: Ring[];
	box: [number, number, number, number];
};

/** Decode rows (server shape) into the lookup list: rings plus a bounding box per state. */
export function buildStateIndex(rows: StateBoundaryRow[]): StateIndexEntry[] {
	return rows.flatMap(({ rings, ...info }) => {
		const decoded = decodePolylines(rings);
		const points = decoded.flat();
		if (!points.length) return [];
		const lats = points.map((p) => p.lat);
		const lngs = points.map((p) => p.lng);
		const box: StateIndexEntry['box'] = [
			Math.min(...lats),
			Math.max(...lats),
			Math.min(...lngs),
			Math.max(...lngs),
		];
		return [{ info, rings: decoded, box }];
	});
}

export function inRing(ring: Ring, lat: number, lng: number) {
	let inside = false;
	for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
		const a = ring[i];
		const b = ring[j];
		if (
			a.lat > lat !== b.lat > lat &&
			lng < ((b.lng - a.lng) * (lat - a.lat)) / (b.lat - a.lat) + a.lng
		) {
			inside = !inside;
		}
	}
	return inside;
}

/**
 * A point this close to a state's line, in no state, is that state: simplified coasts miss the
 * shore. Kept small: Windsor ON is about 0.6 km from the Michigan line.
 */
const COAST_MARGIN_KM = 0.5;
const KM_PER_DEGREE = 111.2;

/** Distance in km from a point to the outline of a ring (flat, fine for short distances). */
function getDistanceByRing(ring: Ring, lat: number, lng: number) {
	const kx = KM_PER_DEGREE * Math.cos((lat * Math.PI) / 180);
	let best = Infinity;
	for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
		const ax = (ring[j].lng - lng) * kx;
		const ay = (ring[j].lat - lat) * KM_PER_DEGREE;
		const dx = (ring[i].lng - ring[j].lng) * kx;
		const dy = (ring[i].lat - ring[j].lat) * KM_PER_DEGREE;
		const t = Math.max(0, Math.min(1, -(ax * dx + ay * dy) / (dx * dx + dy * dy || 1)));
		best = Math.min(best, Math.hypot(ax + t * dx, ay + t * dy));
	}
	return best;
}

/**
 * The state of a point, from a list built by `buildStateIndex`: the one holding it, else the one
 * whose line is within `COAST_MARGIN_KM`, else null. Shared by the server and the browser.
 */
export function searchIndexedStateByPoint(
	index: StateIndexEntry[],
	lat: number,
	lng: number,
): StateInfo | null {
	if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
	const padLat = COAST_MARGIN_KM / KM_PER_DEGREE;
	const padLng = padLat / Math.max(Math.cos((lat * Math.PI) / 180), 0.1);
	const close = index.filter(
		({ box }) =>
			lat >= box[0] - padLat &&
			lat <= box[1] + padLat &&
			lng >= box[2] - padLng &&
			lng <= box[3] + padLng,
	);
	const holding = close.find(({ rings }) => rings.some((ring) => inRing(ring, lat, lng)));
	if (holding) return holding.info;
	let nearest: StateInfo | null = null;
	let distance = COAST_MARGIN_KM;
	for (const { info, rings } of close) {
		for (const ring of rings) {
			const km = getDistanceByRing(ring, lat, lng);
			if (km <= distance) {
				nearest = info;
				distance = km;
			}
		}
	}
	return nearest;
}
