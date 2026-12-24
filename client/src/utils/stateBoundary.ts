import {
	buildStateIndex,
	searchIndexedStateByPoint,
	type StateBoundaryRow,
	type StateIndexEntry,
	type StateInfo,
} from '../../../helpers/stateBoundary';
import { getStored, setStored } from './storage';
import { getJson } from './fetchJson';

/**
 * State boundaries cached in the browser (IndexedDB via storage.ts), for a sync lookup by lat/lng.
 * Source: GET /api/geo/state-boundaries (one small JSON, about 330 KB: state info + encoded rings).
 * `loadStateBoundaries` reads the local copy and downloads only when it is missing or older than
 * 7 days; `syncStateBoundaries` always downloads. After either one, `searchStateByPoint` is sync.
 */
const STORE_KEY = 'geo:state-boundaries:2';
let entries: StateIndexEntry[] = [];
let loading: Promise<number> | null = null;

function apply(rows: StateBoundaryRow[]) {
	entries = buildStateIndex(rows);
	return entries.length;
}

/** Download, store in IndexedDB and use. Returns the state count (0 on failure). */
export async function syncStateBoundaries(): Promise<number> {
	try {
		const states = (await getJson<{ states: StateBoundaryRow[] }>('/api/geo/state-boundaries'))
			?.states;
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
		const count = stored?.length ? apply(stored) : await syncStateBoundaries();
		if (!count) loading = null; // nothing yet: a later call tries again
		return count;
	})();
	return loading;
}

/** State info for a point. Sync: null until `loadStateBoundaries` has finished, or outside any state. */
export type { StateInfo };

export function searchStateByPoint(lat: number, lng: number): StateInfo | null {
	return searchIndexedStateByPoint(entries, lat, lng);
}
