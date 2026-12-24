/**
 * Vue state of one workflow: moving, URL and saving (docs/integration/workflow/). No lifecycle
 * hooks and no router: the host calls `mount` and `showStep` and gives `url`.
 */
import { ref, shallowRef } from 'vue';
import {
	createNavigator,
	replayState,
	startState,
	UnknownOutcome,
	type Rule,
	type Submit,
	type WorkflowDefinition,
	type WorkflowState,
} from '../../../helpers/workflow';
import type { Result } from '../../../helpers/types/result';
import { getResult, postJson } from '../utils/fetchJson';

export interface WorkflowApi {
	get: (id: string) => Promise<Result<{ state: WorkflowState | null }>>;
	save: (id: string, state: WorkflowState) => Promise<Result<{ revision: number }>>;
	clear: (id: string) => Promise<Result<unknown>>;
}

export interface WorkflowUrl {
	push: (step: string) => void;
	replace: (step: string) => void;
	/** One step back: the browser's history when its last entry is that step. */
	back: (step: string) => void;
}

export type WorkflowNote = '' | 'resumed' | 'expired' | 'updated' | 'changed';

export interface UseWorkflowOptions {
	/** From the first paint. `null`: nothing saved. `undefined`: not loaded yet. */
	saved?: WorkflowState | null;
	/** `?step=` of the first URL. */
	urlStep?: string;
	api?: WorkflowApi;
	url?: WorkflowUrl;
	confirm?: (text: string) => boolean | Promise<boolean>;
}

const serverApi: WorkflowApi = {
	get: (id) => getResult(`/api/workflow/get?id=${encodeURIComponent(id)}`),
	save: (id, state) => postJson('/api/workflow/save', { id, state }),
	clear: (id) => postJson('/api/workflow/clear', { id }),
};

const noUrl: WorkflowUrl = { push() {}, replace() {}, back() {} };

const newRunId = () =>
	Array.from(crypto.getRandomValues(new Uint32Array(3)), (n) => n.toString(36)).join('-');

export function useWorkflow(
	definition: WorkflowDefinition,
	{ rules, submits }: { rules?: Record<string, Rule>; submits?: Record<string, Submit> },
	{ saved, urlStep, api = serverApi, url = noUrl, confirm }: UseWorkflowOptions = {},
) {
	const { id, version, start } = definition;
	const known = (state: WorkflowState) => state.path.every((step) => definition.steps[step]);
	const usable = !!saved && saved.version === version && known(saved);
	const state = shallowRef(usable ? saved : startState(definition, newRunId()));
	const busy = ref(false);
	/** '' | 'unavailable' (retry) | 'maybe' (sent or not: the user decides). */
	const error = ref<'' | 'unavailable' | 'maybe'>('');
	/** The step whose send has an unknown outcome. */
	const maybe = ref('');
	const note = ref<WorkflowNote>('');
	const saveFailed = ref(false);
	/** False while the state is loading or being replayed. */
	const ready = ref(saved === null || usable);
	/** Sent with another version and it cannot be shown: only a new start is left. */
	const blocked = ref(false);
	/** Counts states taken from the server: a new value means "draw the step again". */
	const loads = ref(0);
	/** A damaged state must be deleted before the next save. */
	let wipe = false;

	const resumed = (s: WorkflowState) => s.path.length > 1 || s.done || s.lock > 0;
	if (usable) note.value = resumed(saved) ? 'resumed' : '';
	else if (saved === null && urlStep && urlStep !== start) note.value = 'expired';

	const nav = createNavigator(definition, {
		get: () => state.value,
		set: (next) => {
			state.value = next;
		},
		rules,
		submits,
		confirm,
		onBusy: (value) => {
			busy.value = value;
		},
	});

	function clearMessages() {
		error.value = '';
		maybe.value = '';
		note.value = '';
	}

	/** Takes what the server has. `null`: it expired. */
	async function adopt(loaded: WorkflowState | null, reason: WorkflowNote) {
		nav.cancel();
		clearMessages();
		blocked.value = false;
		let next = loaded;
		if (next && next.version !== version) {
			const replayed = await replayState(definition, next, rules);
			blocked.value = !replayed;
			if (replayed) next = replayed;
			else {
				state.value = { ...startState(definition, newRunId()), revision: next.revision };
				note.value = 'changed';
				loads.value += 1;
				return;
			}
		}
		if (next && !known(next)) next = null;
		if (next) {
			state.value = next;
			note.value = reason;
		} else {
			state.value = startState(definition, newRunId());
			// Something is stored but unreadable, or gone: delete it so that saving works.
			wipe ||= !!loaded;
			note.value = loaded || reason ? 'expired' : '';
		}
		loads.value += 1;
	}

	let saving: Promise<void> | null = null;
	let dirty = false;

	/** One request at a time; a save asked meanwhile sends the newest state once. */
	async function flush() {
		while (dirty) {
			dirty = false;
			if (wipe) {
				const cleared = await api.clear(id);
				if (!cleared.ok) {
					saveFailed.value = true;
					return;
				}
				wipe = false;
				state.value = { ...state.value, revision: 0 };
			}
			const sent = state.value;
			const result = await api.save(id, sent);
			if (result.ok) {
				saveFailed.value = false;
				state.value = { ...state.value, revision: result.data.revision };
			} else if (result.error.code === 'conflict') {
				const loaded = await api.get(id);
				if (!loaded.ok) {
					saveFailed.value = true;
					return;
				}
				dirty = false;
				const newer = loaded.data.state;
				await adopt(newer, newer ? 'updated' : 'expired');
				url.replace(state.value.step);
			} else {
				// Kept in memory: the next save sends it.
				saveFailed.value = true;
			}
		}
	}

	function save() {
		dirty = true;
		saving ??= flush().finally(() => {
			saving = null;
		});
		return saving;
	}

	async function move(run: () => ReturnType<typeof nav.next>) {
		if (!ready.value || blocked.value) return 'ignored' as const;
		const from = state.value.step;
		error.value = '';
		const result = await run();
		if (result.status === 'ignored' || result.status === 'cancelled') return result.status;
		if (result.status === 'error') {
			const unknown = result.error instanceof UnknownOutcome;
			error.value = unknown ? 'maybe' : 'unavailable';
			if (unknown) maybe.value = from;
		} else {
			clearMessages();
			if (state.value.step !== from) url.push(state.value.step);
		}
		void save();
		return result.status;
	}

	function moved(ok: boolean, then: (step: string) => void) {
		if (!ok) return false;
		clearMessages();
		then(state.value.step);
		void save();
		return true;
	}

	return {
		state,
		busy,
		error,
		maybe,
		note,
		saveFailed,
		ready,
		blocked,
		loads,
		next: (value?: unknown) =>
			move(() => nav.next(value, { again: maybe.value === state.value.step })),
		skip: () => move(() => nav.skip()),
		back: () => moved(nav.back(), url.back),
		goTo: (step: string) => moved(nav.goTo(step), url.push),
		reset() {
			nav.reset(newRunId());
			clearMessages();
			blocked.value = false;
			wipe = true;
			url.replace(start);
			void save();
		},
		/** The browser's URL changed (Back, Forward, typed). */
		showStep(step: string | undefined) {
			const current = state.value;
			if (!ready.value || step === current.step) return;
			const previous = current.path[current.path.indexOf(current.step) - 1];
			const ok =
				!!step &&
				!blocked.value &&
				(step === previous ? nav.back() : nav.goTo(step) || nav.forward(step));
			if (!moved(ok, () => {})) url.replace(current.step);
		},
		/** Client only: loads or replays when needed, then makes the URL and the step agree. */
		async mount(step: string | undefined) {
			if (!ready.value) {
				const loaded = saved ? null : await api.get(id);
				if (loaded && !loaded.ok) {
					error.value = 'unavailable';
					ready.value = true;
					url.replace(state.value.step);
					return;
				}
				const found = loaded?.ok ? loaded.data.state : saved!;
				await adopt(found, found && resumed(found) ? 'resumed' : '');
				ready.value = true;
				if (found && !blocked.value) void save();
			}
			this.showStep(step ?? state.value.step);
			if (step === undefined) url.replace(state.value.step);
		},
		/** Resolves when nothing is left to save (tests). */
		saved: () => saving ?? Promise.resolve(),
	};
}
