import localforage from 'localforage';
import { MINUTE_MS } from '../../../helpers/time';
import { getJson } from './fetchJson';

/**
 * Offline per-state pack cache (geo, school, poi): each pack from /api/<label>/pack/:state lives in
 * IndexedDB (localforage `vue-cui` / `<label>`, key = state code). `load` reads the local copy,
 * `sync` only downloads states whose version changed. Server side: `csvPacks` in server/routes/api.ts.
 */
type Pack<Raw> = { format: number; version: string; rows: Raw };
type Manifest = { format: number; states: Record<string, string>; profiles?: string[] };

export type StatePackOptions<Raw, Row> = {
	format: number;
	unpack: (rows: Raw, state: string) => Row[];
	/** Parallel pack downloads. */
	concurrency?: number;
	/** Reuse a manifest this long: a query per keystroke must not cost a round trip each. */
	manifestTtl?: number;
	/** Drop stored states the manifest no longer lists. */
	prune?: boolean;
	/** Data changed: `done` false while packs still arrive. */
	onChange?: (done: boolean) => void;
	onManifest?: (manifest: Manifest) => void;
};

export function statePackCache<Row, Raw = string[][]>(
	label: string,
	{
		format,
		unpack,
		concurrency = 2,
		manifestTtl = MINUTE_MS,
		prune = false,
		onChange,
		onManifest,
	}: StatePackOptions<Raw, Row>,
) {
	const db =
		typeof window !== 'undefined'
			? localforage.createInstance({ name: 'vue-cui', storeName: label })
			: null;
	const byState = new Map<string, Row[]>();
	const versions = new Map<string, string>();
	let loading: Promise<number> | null = null;
	let manifest: Manifest | null = null;
	let manifestAt = 0;
	const count = () => [...byState.values()].reduce((n, rows) => n + rows.length, 0);

	function put(state: string, pack: Pack<Raw>) {
		byState.set(state, unpack(pack.rows, state));
		versions.set(state, pack.version);
	}

	/** Read every stored pack into memory. Returns the row count. */
	function load(): Promise<number> {
		if (!db) return Promise.resolve(0);
		loading ||= (async () => {
			try {
				await db.iterate<Pack<Raw>, void>((pack, state) => {
					if (pack?.format === format) put(state, pack);
				});
			} catch {
				// storage blocked: memory only
			}
			onChange?.(true);
			return count();
		})();
		return loading;
	}

	/** Sync packs by state (omit `states` for every state the server has). Returns the row count. */
	async function sync(
		states?: string[],
		onProgress?: (done: number, total: number) => void,
	): Promise<number> {
		if (!db) return 0;
		await load();
		if (!manifest || Date.now() - manifestAt > manifestTtl) {
			manifest = await getJson<Manifest>(`/api/${label}/manifest`);
			manifestAt = Date.now();
			if (manifest) onManifest?.(manifest);
		}
		if (manifest?.format !== format) return count();
		const latest = manifest.states;
		const writes: Promise<unknown>[] = [];
		if (prune) {
			for (const state of [...byState.keys()].filter((s) => !latest[s])) {
				byState.delete(state);
				versions.delete(state);
				writes.push(db.removeItem(state));
			}
		}
		const wanted = states
			? states.map((s) => s.toUpperCase()).filter((s) => latest[s])
			: Object.keys(latest);
		const todo = wanted.filter((state) => versions.get(state) !== latest[state]);
		let done = 0;
		const worker = async () => {
			for (let state = todo.shift(); state; state = todo.shift()) {
				const pack = await getJson<Pack<Raw>>(`/api/${label}/pack/${state}?v=${latest[state]}`);
				if (!pack) continue;
				put(state, pack);
				onChange?.(false);
				writes.push(db.setItem(state, pack));
				onProgress?.(++done, done + todo.length);
			}
		};
		await Promise.all(Array.from({ length: concurrency }, worker));
		onChange?.(true);
		// quota or private mode: the memory copy still works
		await Promise.allSettled(writes);
		return count();
	}

	const searchRowsByState = (state?: string) =>
		state ? byState.get(state.toUpperCase()) || [] : [...byState.values()].flat();

	return { load, sync, searchRowsByState };
}
