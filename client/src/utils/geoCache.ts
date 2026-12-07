import localforage from 'localforage';
import {
	GEO_PACK_FORMAT,
	buildGeoIndex,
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

let builtAt = 0;

function rebuild() {
	builtAt = Date.now();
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
	const latest: Record<string, string> = manifest.states;
	const removed = [...byState.keys()].filter((state) => !latest[state]);
	removed.forEach((state) => {
		byState.delete(state);
		versions.delete(state);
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
			// search sees new states while syncing; the index (~40 ms) is rebuilt at most every 250 ms
			if (Date.now() - builtAt > 250) rebuild();
			writes.push(db.setItem(state, pack));
			onProgress?.(++done, done + todo.length);
		}
	};
	await Promise.all([worker(), worker(), worker(), worker()]);
	if (done || removed.length) rebuild();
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
