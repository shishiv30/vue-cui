/**
 * Saved workflow states, in memory on one server, keyed by session id and workflow id.
 * Not `req.session`: page views rewrite it, so two requests at once could lose answers.
 */
import { fail, ok, type Result } from '../../helpers/types/result.js';
import type { WorkflowState } from '../../helpers/workflow.js';
import { DAY_MS } from '../../helpers/time.js';

export interface StoreOptions {
	maxEntries?: number;
	/** One state, as JSON characters. */
	maxStateSize?: number;
	/** All states together. */
	maxTotalSize?: number;
	ttlMs?: number;
	now?: () => number;
}

export interface RunOptions {
	/** The user was told the outcome is unknown and chose to send again. */
	again?: boolean;
}

/** A send that ended like this may or may not have arrived. */
const UNKNOWN_OUTCOME = ['unavailable', 'server_error'];

export function createWorkflowStore({
	maxEntries = 10_000,
	maxStateSize = 16 * 1024,
	maxTotalSize = 20 * 1024 * 1024,
	ttlMs = DAY_MS,
	now = Date.now,
}: StoreOptions = {}) {
	// Both maps keep the oldest write first.
	const states = new Map<string, { json: string; at: number }>();
	const runs = new Map<
		string,
		{ result: Promise<Result<unknown>>; at: number; unknown: boolean }
	>();
	let total = 0;
	const keyOf = (sessionId: string, id: string) => `${sessionId}\n${id}`;

	function drop(key: string) {
		total -= states.get(key)?.json.length ?? 0;
		states.delete(key);
	}

	function read(key: string): WorkflowState | null {
		const entry = states.get(key);
		if (!entry) return null;
		if (now() - entry.at >= ttlMs) {
			drop(key);
			return null;
		}
		return JSON.parse(entry.json);
	}

	return {
		get: (sessionId: string, id: string) => read(keyOf(sessionId, id)),

		/** Checks and writes in one go (no await), so of two saves with one revision one wins. */
		save(sessionId: string, state: WorkflowState): Result<{ revision: number }> {
			const key = keyOf(sessionId, state.id);
			const old = read(key);
			if (state.revision !== (old?.revision ?? 0)) return fail('conflict');
			// What was sent stays sent: within one run `lock` and the steps under it do not change.
			if (
				old?.runId === state.runId &&
				(state.lock < old.lock ||
					old.path.slice(0, old.lock).some((step, i) => state.path[i] !== step))
			) {
				return fail('conflict');
			}
			const revision = state.revision + 1;
			const json = JSON.stringify({ ...state, revision });
			if (json.length > maxStateSize) return fail('invalid_input');
			drop(key);
			for (const [first, entry] of states) {
				const full = states.size >= maxEntries || total + json.length > maxTotalSize;
				if (!full && now() - entry.at < ttlMs) break;
				drop(first);
			}
			states.set(key, { json, at: now() });
			total += json.length;
			return ok({ revision });
		},

		clear(sessionId: string, id: string) {
			drop(keyOf(sessionId, id));
		},

		/** Login: call with the old id that `regenerateSession` resolves with. */
		move(oldId: string, newId: string) {
			const prefix = keyOf(oldId, '');
			for (const [key, entry] of [...states]) {
				if (!key.startsWith(prefix)) continue;
				states.delete(key);
				states.set(keyOf(newId, key.slice(prefix.length)), entry);
			}
		},

		/**
		 * Sends once per run and step. A repeat gets the same result. A clear failure may be
		 * retried; an unknown outcome (timeout, upstream down, a throw) only with `again`.
		 */
		runOnce<T>(
			runId: string,
			step: string,
			fn: () => Promise<Result<T>>,
			{ again = false }: RunOptions = {},
		): Promise<Result<T>> {
			const key = `${runId}\n${step}`;
			const known = runs.get(key);
			if (known && now() - known.at < ttlMs && !(again && known.unknown)) {
				return known.result as Promise<Result<T>>;
			}
			runs.delete(key);
			if (runs.size >= maxEntries) runs.delete(runs.keys().next().value!);
			const entry = { at: now(), unknown: false } as NonNullable<ReturnType<typeof runs.get>>;
			const result = (async () => fn())()
				.catch(() => fail('unavailable'))
				.then((answer) => {
					if (!answer.ok) {
						entry.unknown = UNKNOWN_OUTCOME.includes(answer.error.code);
						// Surely not sent: forget it, so the next try runs.
						if (!entry.unknown && runs.get(key) === entry) runs.delete(key);
					}
					return answer;
				});
			entry.result = result;
			runs.set(key, entry);
			return result;
		},
	};
}

export const workflowStore = createWorkflowStore();
export const moveWorkflows = workflowStore.move;
export const runOnce = workflowStore.runOnce;
