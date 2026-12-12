import localforage from 'localforage';
import { POI_PACK_FORMAT, unpackPoiRows, type PoiRow } from '../../../helpers/poiSync';
import { findAnchors } from '../../../helpers/poiSearch';
import { statePackCache } from './statePackCache';

/** Offline anchor POI cache (IndexedDB store `poi`): employers, campuses, hospitals, airports, malls. */
const cache = statePackCache<PoiRow>('poi', POI_PACK_FORMAT, unpackPoiRows);

export const loadPois = cache.load;
export const syncPois = cache.sync;

/** Anchors named `name` in `state`, nearest to `center` first. The state must be synced. */
export function findAnchorsOffline(
	name: string,
	state: string,
	center?: { lat: number; lng: number; km?: number },
	size = 5,
): PoiRow[] {
	return findAnchors(cache.rowsOf(state), name, center, size);
}

/**
 * City category POIs (cafes, gyms, parks…) from /api/poi/city/<path>, kept in IndexedDB
 * (`vue-cui` / `poiCity`, key = city path) for CITY_TTL. Rows: POI_COLUMNS, `category` = key.
 */
const CITY_TTL = 7 * 24 * 3600_000;
const cityDb =
	typeof window !== 'undefined'
		? localforage.createInstance({ name: 'vue-cui', storeName: 'poiCity' })
		: null;
const cities = new Map<string, PoiRow[]>();

export async function cityPois(path: string): Promise<PoiRow[]> {
	if (cities.has(path)) return cities.get(path)!;
	type Stored = { format: number; t: number; rows: string[][] };
	let stored = await cityDb?.getItem<Stored>(path).catch(() => null);
	if (!stored || stored.format !== POI_PACK_FORMAT || Date.now() - stored.t > CITY_TTL) {
		const pack = await fetch(`/api/poi/city/${path}`)
			.then((r) => (r.ok ? r.json() : null))
			.catch(() => null);
		if (!pack) return stored ? unpackPoiRows(stored.rows) : [];
		stored = { format: pack.format, t: Date.now(), rows: pack.rows };
		// quota or private mode: the memory copy still works
		await cityDb?.setItem(path, stored).catch(() => {});
	}
	const rows = unpackPoiRows(stored.rows);
	cities.set(path, rows);
	return rows;
}
