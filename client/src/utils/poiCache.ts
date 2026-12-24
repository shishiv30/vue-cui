import { POI_PACK_FORMAT, unpackPoiRows, type PoiRow } from '../../../helpers/poiSync';
import { searchPoisByName, searchPoisByCategory } from '../../../helpers/poiSearch';
import { statePackCache } from './statePackCache';

/** Offline anchor POI cache (IndexedDB store `poi`): employers, campuses, hospitals, airports, malls. */
const cache = statePackCache<PoiRow>('poi', { format: POI_PACK_FORMAT, unpack: unpackPoiRows });

export const syncPois = cache.sync;

/** Anchors named `name` in `state`, nearest to `center` first. The state must be synced. */
export function searchPoisByNameOffline(
	name: string,
	state: string,
	center?: { lat: number; lng: number; km?: number },
	size = 5,
): PoiRow[] {
	return searchPoisByName(cache.searchRowsByState(state), name, center, size);
}

/** Rows of the kinds `keys` within `miles` of `center` in `state`, nearest first. */
export function searchPoisByCategoryOffline(
	keys: string[],
	state: string,
	center: { lat: number; lng: number },
	miles: number,
	size = 5,
): PoiRow[] {
	return searchPoisByCategory(cache.searchRowsByState(state), keys, center, miles, size);
}
