import localforage from 'localforage';

/**
 * Offline per-state pack cache (school, poi): each pack from /api/<label>/pack/:state lives in
 * IndexedDB (localforage `vue-cui` / `<label>`, key = state code). `load` reads the local copy,
 * `sync` only downloads states whose version changed. Server side: `csvPacks` in server/routes/api.ts.
 */
const MANIFEST_TTL = 60_000;

type Pack = { format: number; state: string; version: string; rows: string[][] };

export function statePackCache<Row>(
	label: string,
	format: number,
	unpack: (rows: string[][]) => Row[],
) {
	const db =
		typeof window !== 'undefined'
			? localforage.createInstance({ name: 'vue-cui', storeName: label })
			: null;
	const byState = new Map<string, Row[]>();
	const versions = new Map<string, string>();
	let loading: Promise<number> | null = null;
	let manifest: { format: number; states: Record<string, string> } | null = null;
	let manifestAt = 0;
	const count = () => [...byState.values()].reduce((n, rows) => n + rows.length, 0);

	/** Read every stored pack into memory. Returns the row count. */
	function load(): Promise<number> {
		if (!db) return Promise.resolve(0);
		loading ||= (async () => {
			try {
				await db.iterate<Pack, void>((pack, state) => {
					if (pack?.format !== format) return;
					byState.set(state, unpack(pack.rows));
					versions.set(state, pack.version);
				});
			} catch {
				// storage blocked: memory only
			}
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
		// One manifest per minute: a query per keystroke must not cost a round trip each.
		if (!manifest || Date.now() - manifestAt > MANIFEST_TTL) {
			manifest = await fetch(`/api/${label}/manifest`).then((r) => r.json());
			manifestAt = Date.now();
		}
		if (manifest!.format !== format) return count();
		const latest = manifest!.states;
		const wanted = states
			? states.map((s) => s.toUpperCase()).filter((s) => latest[s])
			: Object.keys(latest);
		const todo = wanted.filter((state) => versions.get(state) !== latest[state]);
		const writes: Promise<unknown>[] = [];
		let done = 0;
		const worker = async () => {
			for (let state = todo.shift(); state; state = todo.shift()) {
				const pack: Pack = await fetch(`/api/${label}/pack/${state}?v=${latest[state]}`).then((r) =>
					r.json(),
				);
				byState.set(state, unpack(pack.rows));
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

	const rowsOf = (state?: string) =>
		state ? byState.get(state.toUpperCase()) || [] : [...byState.values()].flat();

	return { load, sync, rowsOf };
}
