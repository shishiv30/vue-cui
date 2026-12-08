/**
 * Query lifecycle: idle → typing → converting → matching → propagating → completed | noMatch | error.
 * Every edit starts a new query id; work for an older id is dropped (stale), so a slow NLP or
 * animation never overwrites a newer query. Enter runs now; otherwise `debounceMs` after the last edit.
 */
export type Phase =
	'idle' | 'typing' | 'converting' | 'matching' | 'propagating' | 'completed' | 'noMatch' | 'error';

export type RunContext = {
	id: number;
	/** Set the phase; ignored once stale. */
	phase: (phase: Phase) => void;
	stale: () => boolean;
	/** Resolves after `ms`; false when the query went stale meanwhile. */
	wait: (ms: number) => Promise<boolean>;
};

export function createQueryMachine(opts: {
	debounceMs: number;
	run: (text: string, ctx: RunContext) => Promise<void>;
	onPhase: (phase: Phase, id: number) => void;
}) {
	let id = 0;
	let text = '';
	let ran = -1;
	let timer: ReturnType<typeof setTimeout> | undefined;
	const set = (phase: Phase, at: number) => at === id && opts.onPhase(phase, at);

	async function start() {
		clearTimeout(timer);
		const at = id;
		const query = text.trim();
		if (!query || ran === at) return;
		ran = at;
		const ctx: RunContext = {
			id: at,
			phase: (phase) => set(phase, at),
			stale: () => at !== id,
			wait: (ms) => new Promise((done) => setTimeout(() => done(at === id), ms)),
		};
		try {
			await opts.run(query, ctx);
		} catch (err) {
			set('error', at);
			console.error('[geoCanvas] query failed', err);
		}
	}

	return {
		/** The input changed (or `force`: same text, new settings): new query id, restart the debounce. */
		input(value: string, force = false) {
			if (value === text && !force) return;
			text = value;
			id++;
			clearTimeout(timer);
			set(value.trim() ? 'typing' : 'idle', id);
			if (value.trim()) timer = setTimeout(start, opts.debounceMs);
		},
		/** Enter: run now. */
		submit: start,
		stop() {
			clearTimeout(timer);
			id++;
		},
	};
}
