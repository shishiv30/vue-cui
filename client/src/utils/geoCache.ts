import localforage from 'localforage';
import {
	GEO_PACK_FORMAT,
	searchGeoItems,
	unpackGeoRows,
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
let items: GeoItem[] = [];
let loading: Promise<number> | null = null;

function rebuild() {
	items = [...byState.values()].flat();
}

/** Read every stored pack into memory. Returns the geo count. */
export function loadGeo(): Promise<number> {
	if (!db) return Promise.resolve(0);
	loading ||= (async () => {
		try {
			await db.iterate<Pack, void>((pack, state) => {
				if (pack?.format === GEO_PACK_FORMAT) byState.set(state, unpackGeoRows(state, pack.rows));
			});
		} catch {
			// storage blocked: memory only
		}
		rebuild();
		return items.length;
	})();
	return loading;
}

/** Fetch the manifest, download changed states (4 at a time), store them. Returns the geo count. */
export async function syncGeo(onProgress?: (done: number, total: number) => void): Promise<number> {
	if (!db) return 0;
	await loadGeo();
	const manifest = await fetch('/api/geo/manifest').then((r) => r.json());
	if (manifest.format !== GEO_PACK_FORMAT) return items.length;
	const versions: Record<string, string> = manifest.states;
	const stored: Record<string, string> = {};
	await db.iterate<Pack, void>((pack, state) => {
		stored[state] = pack?.format === GEO_PACK_FORMAT ? pack.version : '';
	});
	for (const state of Object.keys(stored)) {
		if (!versions[state]) {
			byState.delete(state);
			await db.removeItem(state);
		}
	}
	const todo = Object.keys(versions).filter((state) => stored[state] !== versions[state]);
	let done = 0;
	const worker = async () => {
		for (let state = todo.shift(); state; state = todo.shift()) {
			const pack: Pack = await fetch(`/api/geo/pack/${state}`).then((r) => r.json());
			byState.set(state, unpackGeoRows(state, pack.rows));
			try {
				await db.setItem(state, { format: pack.format, version: pack.version, rows: pack.rows });
			} catch {
				// quota or private mode: keep the memory copy
			}
			onProgress?.(++done, done + todo.length);
		}
	};
	await Promise.all([worker(), worker(), worker(), worker()]);
	rebuild();
	return items.length;
}

export function geoCount() {
	return items.length;
}

export function searchGeoOffline(text: string, size = 5) {
	return searchGeoItems(items, text, size);
}
