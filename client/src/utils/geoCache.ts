import {
	GEO_PACK_FORMAT,
	buildGeoIndex,
	searchGeoByText,
	searchParentsByGeo,
	searchGeosByText,
	unpackGeoRows,
	type GeoIndex,
	type GeoItem,
	type GeoRow,
} from '../../../helpers/geoQuery';
import { statePackCache } from './statePackCache';

/**
 * Offline geo cache (IndexedDB store `geo`) on the shared state-pack cache.
 * Search always reads the local copy; `syncGeo` only refreshes states whose version changed.
 */
/** Rebuild the index (~40 ms) at most this often while packs arrive. */
const REBUILD_THROTTLE_MS = 250;

let index: GeoIndex = buildGeoIndex([]);
// Geo paths with a detail record, from the manifest.
let profiles = new Set<string>();
let builtAt = 0;

const cache = statePackCache<GeoItem, GeoRow[]>('geo', {
	format: GEO_PACK_FORMAT,
	unpack: (rows, state) => unpackGeoRows(state, rows),
	concurrency: 4,
	manifestTtl: 0,
	prune: true,
	onManifest: (manifest) => (profiles = new Set(manifest.profiles || [])),
	onChange: (done) => {
		if (!done && Date.now() - builtAt < REBUILD_THROTTLE_MS) return;
		builtAt = Date.now();
		index = buildGeoIndex(cache.searchRowsByState());
	},
});

/** Read every stored pack into memory. Returns the geo count. */
export const loadGeo = () => cache.load().then(() => index.items.length);

/** Download changed states, store them. Returns the geo count. */
export const syncGeo = (onProgress?: (done: number, total: number) => void) =>
	cache.sync(undefined, onProgress).then(() => index.items.length);

export function searchGeosByTextOffline(text: string, size = 5) {
	return searchGeosByText(index, text, size);
}

/** The best geo match for a text, or null. */
export function searchGeoByTextOffline(text: string) {
	return searchGeoByText(index, text);
}

/** County and state of a geo, nearest first. */
export function searchParentsByGeoOffline(item: GeoItem) {
	return searchParentsByGeo(index, item);
}

/** True when the geo has a detail record (GET /api/geo/profile/<path>). */
export function hasGeoProfile(path: string) {
	return profiles.has(path);
}

/** The current offline index (names, vocabulary) for the query extractor. */
export function geoIndexOffline() {
	return index;
}
