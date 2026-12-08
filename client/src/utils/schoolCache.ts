import localforage from 'localforage';
import {
	SCHOOL_PACK_FORMAT,
	unpackSchoolRows,
	type SchoolPack,
	type SchoolRow,
} from '../../../helpers/schoolSync';
import {
	filterSchools,
	searchSchools,
	type SchoolArea,
	type SchoolQuery,
} from '../../../helpers/schoolSearch';

/**
 * Offline school cache: each state pack from /api/school/pack/:state lives in IndexedDB
 * (localforage `vue-cui` / `school`, key = state code). Same flow as geoCache.ts:
 * `loadSchools` reads the local copy, `syncSchools` only downloads states whose version changed.
 */
const hasWindow = typeof window !== 'undefined';
const db = hasWindow ? localforage.createInstance({ name: 'vue-cui', storeName: 'school' }) : null;
const byState = new Map<string, SchoolRow[]>();
const versions = new Map<string, string>();
let loading: Promise<number> | null = null;

const count = () => [...byState.values()].reduce((n, rows) => n + rows.length, 0);

/** Read every stored pack into memory. Returns the school count. */
export function loadSchools(): Promise<number> {
	if (!db) return Promise.resolve(0);
	loading ||= (async () => {
		try {
			await db.iterate<SchoolPack, void>((pack, state) => {
				if (pack?.format !== SCHOOL_PACK_FORMAT) return;
				byState.set(state, unpackSchoolRows(pack.rows));
				versions.set(state, pack.version);
			});
		} catch {
			// storage blocked: memory only
		}
		return count();
	})();
	return loading;
}

/**
 * Sync school packs by state. `states` limits the sync (a state pack is big, e.g. TX ~10k rows);
 * omit it to sync every state the server has. Returns the school count.
 */
export async function syncSchools(
	states?: string[],
	onProgress?: (done: number, total: number) => void,
): Promise<number> {
	if (!db) return 0;
	await loadSchools();
	const manifest = await fetch('/api/school/manifest').then((r) => r.json());
	if (manifest.format !== SCHOOL_PACK_FORMAT) return count();
	const latest: Record<string, string> = manifest.states;
	const wanted = states
		? states.map((s) => s.toUpperCase()).filter((s) => latest[s])
		: Object.keys(latest);
	const todo = wanted.filter((state) => versions.get(state) !== latest[state]);
	const writes: Promise<unknown>[] = [];
	let done = 0;
	const worker = async () => {
		for (let state = todo.shift(); state; state = todo.shift()) {
			const pack: SchoolPack = await fetch(`/api/school/pack/${state}?v=${latest[state]}`).then(
				(r) => r.json(),
			);
			byState.set(state, unpackSchoolRows(pack.rows));
			versions.set(state, pack.version);
			writes.push(db.setItem(state, pack));
			onProgress?.(++done, done + todo.length);
		}
	};
	await Promise.all([worker(), worker()]);
	// quota or private mode: the memory copy still works
	await Promise.allSettled(writes);
	return count();
}

/** Schools of the stored states (or of `state` only) matching the query. */
export function filterSchoolsOffline(q: SchoolQuery = {}, state?: string): SchoolRow[] {
	const rows = state ? byState.get(state.toUpperCase()) || [] : [...byState.values()].flat();
	return filterSchools(rows, q);
}

/** Best schools of a geo (state, city, zip, county, neighborhood). Its state must be synced. */
export function searchSchoolsOffline(area: SchoolArea, q: SchoolQuery, size = 5): SchoolRow[] {
	return searchSchools(byState.get(area.state.toUpperCase()) || [], area, q, size);
}
