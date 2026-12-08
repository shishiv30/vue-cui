import localforage from 'localforage';
import {
	GEO_PACK_FORMAT,
	buildGeoIndex,
	findGeoAnchor,
	geoParents,
	searchGeoItems,
	unpackGeoRows,
	type GeoIndex,
	type GeoItem,
	type GeoRow,
} from '../../../helpers/geoQuery';

/**
 * Offline geo cache: every state pack from /api/geo/pack/:state lives in IndexedDB (localforage).
 * Search always reads the local copy; `syncGeo` only refreshes states whose version changed.
 */
type Pack = { format: number; version: string; rows: GeoRow[] };

const hasWindow = typeof window !== 'undefined';
const db = hasWindow ? localforage.createInstance({ name: 'vue-cui', storeName: 'geo' }) : null;
const byState = new Map<string, GeoItem[]>();
// Version of each stored pack, recorded while loading so a sync needs no second read.
const versions = new Map<string, string>();
let index: GeoIndex = buildGeoIndex([]);
let loading: Promise<number> | null = null;
// Geo paths with a detail record, from the manifest.
let profiles = new Set<string>();

let builtAt = 0;
let dirty = false;

/** Rebuild the search index (~40 ms) if states changed, at most once per `throttleMs`. */
function rebuild(throttleMs = 0) {
	if (!dirty || Date.now() - builtAt < throttleMs) return;
	builtAt = Date.now();
	dirty = false;
	index = buildGeoIndex([...byState.values()].flat());
}

/** Read every stored pack into memory. Returns the geo count. */
export function loadGeo(): Promise<number> {
	if (!db) return Promise.resolve(0);
	loading ||= (async () => {
		try {
			await db.iterate<Pack, void>((pack, state) => {
				if (pack?.format !== GEO_PACK_FORMAT) return;
				byState.set(state, unpackGeoRows(state, pack.rows));
				versions.set(state, pack.version);
				dirty = true;
			});
		} catch {
			// storage blocked: memory only
		}
		rebuild();
		return index.items.length;
	})();
	return loading;
}

/** Fetch the manifest, download changed states (4 at a time), store them. Returns the geo count. */
export async function syncGeo(onProgress?: (done: number, total: number) => void): Promise<number> {
	if (!db) return 0;
	await loadGeo();
	const manifest = await fetch('/api/geo/manifest').then((r) => r.json());
	if (manifest.format !== GEO_PACK_FORMAT) return index.items.length;
	profiles = new Set(manifest.profiles || []);
	const latest: Record<string, string> = manifest.states;
	const removed = [...byState.keys()].filter((state) => !latest[state]);
	removed.forEach((state) => {
		byState.delete(state);
		versions.delete(state);
		dirty = true;
	});
	const writes: Promise<unknown>[] = removed.map((state) => db.removeItem(state));
	const todo = Object.keys(latest).filter((state) => versions.get(state) !== latest[state]);
	let done = 0;
	const worker = async () => {
		for (let state = todo.shift(); state; state = todo.shift()) {
			const pack: Pack = await fetch(`/api/geo/pack/${state}?v=${latest[state]}`).then((r) =>
				r.json(),
			);
			byState.set(state, unpackGeoRows(state, pack.rows));
			versions.set(state, pack.version);
			dirty = true;
			rebuild(250); // search sees new states while syncing
			writes.push(db.setItem(state, pack));
			onProgress?.(++done, done + todo.length);
		}
	};
	await Promise.all([worker(), worker(), worker(), worker()]);
	rebuild();
	// quota or private mode: the memory copy still works
	await Promise.allSettled(writes);
	return index.items.length;
}

export function geoCount() {
	return index.items.length;
}

export function searchGeoOffline(text: string, size = 5) {
	return searchGeoItems(index, text, size);
}

/** The best geo match for a text, or null. */
export function findGeoOffline(text: string) {
	return findGeoAnchor(index, text);
}

/** County and state of a geo, nearest first. */
export function geoParentsOffline(item: GeoItem) {
	return geoParents(index, item);
}

/** True when the geo has a detail record (GET /api/geo/profile/<path>). */
export function hasGeoProfile(path: string) {
	return profiles.has(path);
}

/** The current offline index (names, vocabulary) for the query extractor. */
export function geoIndexOffline() {
	return index;
}
