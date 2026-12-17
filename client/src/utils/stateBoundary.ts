import { decodePolylines } from '../components/mapPolyline';
import { getStored, setStored } from './storage';

/**
 * State boundaries cached in the browser (IndexedDB via storage.ts), for a sync lookup by lat/lng.
 * Source: GET /api/geo/state-boundaries (one small JSON, about 250 KB: state info + encoded rings).
 * `loadStateBoundaries` reads the local copy and downloads only when it is missing or older than
 * 7 days; `syncStateBoundaries` always downloads. After either one, `getStateByLatLng` is sync.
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
type Entry = { info: StateInfo; rings: Ring[]; box: [number, number, number, number] };

const STORE_KEY = 'geo:state-boundaries:1';
let entries: Entry[] = [];
let loading: Promise<number> | null = null;

/** Decode rows (server shape) into the lookup list: rings plus a bounding box per state. */
export function buildStateIndex(rows: StateBoundaryRow[]): Entry[] {
	return rows.flatMap(({ rings, ...info }) => {
		const decoded = decodePolylines(rings);
		const points = decoded.flat();
		if (!points.length) return [];
		const lats = points.map((p) => p.lat);
		const lngs = points.map((p) => p.lng);
		const box: Entry['box'] = [
			Math.min(...lats),
			Math.max(...lats),
			Math.min(...lngs),
			Math.max(...lngs),
		];
		return [{ info, rings: decoded, box }];
	});
}

function inRing(ring: Ring, lat: number, lng: number) {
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
export function findStateInIndex(index: Entry[], lat: number, lng: number): StateInfo | null {
	if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
	for (const { info, rings, box } of index) {
		if (lat < box[0] || lat > box[1] || lng < box[2] || lng > box[3]) continue;
		if (rings.some((ring) => inRing(ring, lat, lng))) return info;
	}
	return null;
}

function apply(rows: StateBoundaryRow[]) {
	entries = buildStateIndex(rows);
	return entries.length;
}

/** Download, store in IndexedDB and use. Returns the state count (0 on failure). */
export async function syncStateBoundaries(): Promise<number> {
	try {
		const res = await fetch('/api/geo/state-boundaries');
		if (!res.ok) return 0;
		const { states } = (await res.json()) as { states: StateBoundaryRow[] };
		if (!Array.isArray(states) || !states.length) return 0;
		await setStored(STORE_KEY, states);
		return apply(states);
	} catch {
		return 0;
	}
}

/** Local copy first (IndexedDB), else download. Safe to call many times. Returns the state count. */
export function loadStateBoundaries(): Promise<number> {
	loading ||= (async () => {
		const stored = await getStored<StateBoundaryRow[]>(STORE_KEY);
		return stored?.length ? apply(stored) : syncStateBoundaries();
	})();
	return loading;
}

/** State info for a point. Sync: null until `loadStateBoundaries` has finished, or outside any state. */
export function getStateByLatLng(lat: number, lng: number): StateInfo | null {
	return findStateInIndex(entries, lat, lng);
}
