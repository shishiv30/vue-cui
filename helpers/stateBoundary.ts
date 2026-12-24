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

/** State containing the point, from a list built by `buildStateIndex`. Null outside every state. */
export function searchIndexedStateByPoint(
	index: StateIndexEntry[],
	lat: number,
	lng: number,
): StateInfo | null {
	if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
	for (const { info, rings, box } of index) {
		if (lat < box[0] || lat > box[1] || lng < box[2] || lng > box[3]) continue;
		if (rings.some((ring) => inRing(ring, lat, lng))) return info;
	}
	return null;
}
