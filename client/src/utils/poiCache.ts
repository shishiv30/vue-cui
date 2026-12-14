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
