/**
 * Workflow types and moving logic. Pure: no Vue, fetch, clock or browser objects.
 * Rules: docs/integration/workflow/definition.md and navigation.md.
 */

/** What the user entered, by step id. */
export type Answers = Record<string, unknown>;

export type Rule = (answers: Answers) => string | Promise<string>;

/** Sends something. A rejected promise means it failed. `again`: the user chose to send again. */
export type Submit = (input: {
	runId: string;
	step: string;
	answers: Answers;
	again?: boolean;
}) => unknown;

/** A `submit` may or may not have arrived (a timeout). Only the user may send it again. */
export class UnknownOutcome extends Error {}

export type WorkflowNext = string | { rule: string; to: Record<string, string>; else?: string };

export interface WorkflowStep {
	title: string;
	comp: string;
	data?: Record<string, unknown>;
	/** Missing means the last step. */
	next?: WorkflowNext;
	back?: boolean;
	confirm?: string;
	submit?: string;
	resets?: string[];
	optional?: boolean;
}

export interface WorkflowDefinition {
	id: string;
	version: number;
	start: string;
	steps: Record<string, WorkflowStep>;
}

export interface WorkflowState {
	id: string;
	version: number;
	runId: string;
	step: string;
	path: string[];
	answers: Answers;
	/** Back cannot go before this index of `path`. */
	lock: number;
	revision: number;
	done: boolean;
}

export function startState(definition: WorkflowDefinition, runId: string): WorkflowState {
	const { id, version, start } = definition;
	return {
		id,
		version,
		runId,
		step: start,
		path: [start],
		answers: {},
		lock: 0,
		revision: 0,
		done: false,
	};
}

export function canBack(definition: WorkflowDefinition, state: WorkflowState): boolean {
	return (
		state.path.indexOf(state.step) > state.lock && definition.steps[state.step]?.back !== false
	);
}

export function canGoTo(state: WorkflowState, step: string): boolean {
	const target = state.path.indexOf(step);
	return target >= state.lock && target < state.path.indexOf(state.step);
}

/** A step ahead that is still in `path` was reached by Next before: browser Forward may go there. */
export function canForward(state: WorkflowState, step: string): boolean {
	return state.path.indexOf(step) > state.path.indexOf(state.step);
}

/** Deep equality for JSON values. */
function isSame(a: unknown, b: unknown): boolean {
	if (a === b) return true;
	if (!a || !b || typeof a !== 'object' || typeof b !== 'object') return false;
	if (Array.isArray(a) !== Array.isArray(b)) return false;
	const left = a as Record<string, unknown>;
	const right = b as Record<string, unknown>;
	const keys = Object.keys(left);
	return (
		keys.length === Object.keys(right).length &&
		keys.every((key) => key in right && isSame(left[key], right[key]))
	);
}

/** Stores the current step's answer. `undefined` removes it. A changed answer applies `resets`. */
function setAnswer(
	definition: WorkflowDefinition,
	state: WorkflowState,
	value: unknown,
): WorkflowState {
	const answers = { ...state.answers };
	const changed = state.step in answers && !isSame(answers[state.step], value);
	if (changed) {
		for (const id of definition.steps[state.step].resets ?? []) delete answers[id];
	}
	if (value === undefined) delete answers[state.step];
	else answers[state.step] = value;
	return { ...state, answers, done: false };
}

async function findTarget(
	next: WorkflowNext,
	answers: Answers,
	rules: Record<string, Rule>,
): Promise<string> {
	if (typeof next === 'string') return next;
	const rule = rules[next.rule];
	if (!rule) throw new Error(`workflow: unknown rule "${next.rule}"`);
	const key = await rule(answers);
	const target = Object.hasOwn(next.to, key) ? next.to[key] : next.else;
	if (!target) throw new Error(`workflow: no target for "${key}"`);
	return target;
}

/** Moves forward (or around a loop) to the target that `next` gave. */
function moveTo(
	definition: WorkflowDefinition,
	state: WorkflowState,
	target: string,
): WorkflowState {
	if (!definition.steps[target]) throw new Error(`workflow: unknown step "${target}"`);
	const moved = { ...state, step: target, done: false };
	const current = state.path.indexOf(state.step);
	if (state.path[current + 1] === target) return moved;
	const known = state.path.indexOf(target);
	if (known !== -1 && known <= current) {
		if (known < state.lock) throw new Error(`workflow: step "${target}" is locked`);
		return moved;
	}
	const path = [...state.path.slice(0, current + 1), target];
	const answers = Object.fromEntries(
		Object.entries(state.answers).filter(([id]) => path.includes(id)),
	);
	return { ...moved, path, answers };
}

export interface NavigatorDeps {
	get: () => WorkflowState;
	set: (state: WorkflowState) => void;
	rules?: Record<string, Rule>;
	submits?: Record<string, Submit>;
	/** Asks the `confirm` question. Without it the answer is "no". */
	confirm?: (text: string) => boolean | Promise<boolean>;
	onBusy?: (busy: boolean) => void;
}

export type NextResult =
	{ status: 'moved' | 'done' | 'ignored' | 'cancelled' } | { status: 'error'; error: unknown };

/** Runs Next, Back, progress clicks and start over on a state the caller holds. */
export function createNavigator(definition: WorkflowDefinition, deps: NavigatorDeps) {
	const { get, set } = deps;
	let token = 0;
	let busy = false;
	let sending = false;
	/** An answer changed and no move followed: the steps ahead may belong to the old answer. */
	let stale = false;

	function setBusy(value: boolean) {
		if (busy === value) return;
		busy = value;
		deps.onBusy?.(value);
	}

	/** Drops a running Next: its late result is ignored. */
	function cancel() {
		token += 1;
		sending = false;
		setBusy(false);
	}

	async function run(value: unknown, skip: boolean, again = false): Promise<NextResult> {
		const step = definition.steps[get().step];
		if (busy || !step || (skip && !step.optional)) return { status: 'ignored' };
		const own = ++token;
		const late = () => own !== token;
		setBusy(true);
		try {
			if (!skip && step.confirm) {
				const yes = await deps.confirm?.(step.confirm);
				if (!yes || late()) return { status: 'cancelled' };
			}
			if (skip || value !== undefined) {
				const old = get().answers[get().step];
				if (old !== undefined && !isSame(old, value)) stale = true;
				set(setAnswer(definition, get(), value));
			}
			const index = get().path.indexOf(get().step);
			// An index under the lock was already sent: never send it again.
			if (!skip && step.submit && index >= get().lock) {
				const submit = deps.submits?.[step.submit];
				if (!submit) throw new Error(`workflow: unknown submit "${step.submit}"`);
				sending = true;
				const { runId, step: id, answers } = get();
				await submit({ runId, step: id, answers, ...(again && { again }) });
				if (late()) return { status: 'cancelled' };
				sending = false;
				set({ ...get(), lock: index + 1 });
			}
			if (!step.next) {
				set({ ...get(), done: true });
				return { status: 'done' };
			}
			const target = await findTarget(step.next, get().answers, deps.rules ?? {});
			if (late()) return { status: 'cancelled' };
			set(moveTo(definition, get(), target));
			stale = false;
			return { status: 'moved' };
		} catch (error) {
			return late() ? { status: 'cancelled' } : { status: 'error', error };
		} finally {
			if (!late()) {
				sending = false;
				setBusy(false);
			}
		}
	}

	/** Moves to another step of `path`. Cancels a running Next. */
	function jump(step: string): boolean {
		cancel();
		set({ ...get(), step, done: false });
		return true;
	}

	return {
		next: (value?: unknown, { again = false } = {}) => run(value, false, again),
		/** Leaves an `optional` step without an answer. Sends nothing. */
		skip: () => run(undefined, true),
		back(): boolean {
			const state = get();
			if (sending || !canBack(definition, state)) return false;
			return jump(state.path[state.path.indexOf(state.step) - 1]);
		},
		goTo(step: string): boolean {
			if (sending || !canGoTo(get(), step)) return false;
			return jump(step);
		},
		/** Browser Forward. */
		forward(step: string): boolean {
			if (sending || stale || !canForward(get(), step)) return false;
			return jump(step);
		},
		/** Start over. The caller makes the new `runId` and deletes the saved state. */
		reset(runId: string) {
			cancel();
			stale = false;
			set(startState(definition, runId));
		},
		cancel,
	};
}

/**
 * State saved with another `version` (definition.md "Versions"): replays the answers from `start`
 * and stops at the first step that is new, unanswered or has no target. Never runs `submit`.
 * After something was sent the old path is kept as it is, or `null` when it cannot be shown.
 */
export async function replayState(
	definition: WorkflowDefinition,
	saved: WorkflowState,
	rules: Record<string, Rule> = {},
): Promise<WorkflowState | null> {
	const { version, start, steps } = definition;
	if (saved.lock > 0) {
		const shown = saved.path[0] === start && saved.path.every((id) => steps[id]);
		return shown ? { ...saved, version } : null;
	}
	const path = [start];
	let id = start;
	while (saved.path.includes(id)) {
		const step = steps[id];
		const answered = id in saved.answers;
		const passed = answered || (step.optional && id !== saved.step);
		if (!step.next || step.submit || !passed) break;
		let target: string;
		try {
			target = await findTarget(step.next, saved.answers, rules);
		} catch {
			break;
		}
		if (!steps[target] || path.includes(target)) break;
		path.push(target);
		id = target;
	}
	const answers = Object.fromEntries(
		Object.entries(saved.answers).filter(([key]) => path.includes(key)),
	);
	return { ...saved, version, step: id, path, answers, lock: 0, done: false };
}

export interface WorkflowProgressItem {
	id: string;
	title: string;
	state?: 'done' | 'active';
	optional?: boolean;
	/** Done, but before the lock: not clickable. */
	locked?: boolean;
}

export interface WorkflowProgressList {
	/** 1-based number of the current step. */
	current: number;
	/** Only when every `next` ahead is fixed. */
	total?: number;
	steps: WorkflowProgressItem[];
}

export function progressOf(
	definition: WorkflowDefinition,
	state: WorkflowState,
): WorkflowProgressList {
	const index = state.path.indexOf(state.step);
	const ids = state.path.slice(0, index + 1);
	let next = definition.steps[state.step]?.next;
	while (typeof next === 'string' && !ids.includes(next) && definition.steps[next]) {
		ids.push(next);
		next = definition.steps[next].next;
	}
	const steps = ids.map((id, i) => {
		const { title, optional } = definition.steps[id];
		const item: WorkflowProgressItem = { id, title };
		if (optional) item.optional = true;
		if (i < index || (i === index && state.done)) item.state = 'done';
		else if (i === index) item.state = 'active';
		if (i < index && i < state.lock) item.locked = true;
		return item;
	});
	return { current: index + 1, total: next === undefined ? steps.length : undefined, steps };
}

/** Names a definition may use. */
export interface WorkflowNames {
	comps: string[];
	rules: string[];
	submits: string[];
}

const STEP_FIELDS = [
	'title',
	'comp',
	'data',
	'next',
	'back',
	'confirm',
	'submit',
	'resets',
	'optional',
];

function isObject(value: unknown): value is Record<string, unknown> {
	return !!value && typeof value === 'object' && !Array.isArray(value);
}

/** Plain error messages for a definition read from JSON. An empty list means it is fine. */
export function checkDefinition(definition: unknown, names: WorkflowNames): string[] {
	if (!isObject(definition)) return ['definition must be an object'];
	const errors: string[] = [];
	const { id, version, start, steps } = definition;
	if (!id || typeof id !== 'string') errors.push('"id" is required');
	if (!Number.isInteger(version)) errors.push('"version" must be a whole number');
	if (!start || typeof start !== 'string') errors.push('"start" is required');
	if (!isObject(steps)) return [...errors, '"steps" is required'];
	const exists = (target: unknown) => typeof target === 'string' && Object.hasOwn(steps, target);
	if (typeof start === 'string' && start && !exists(start)) {
		errors.push(`start: unknown step "${start}"`);
	}

	const targets: Record<string, string[]> = {};
	let lastSteps = 0;
	for (const [key, step] of Object.entries(steps)) {
		const fail = (message: string) => errors.push(`step "${key}": ${message}`);
		targets[key] = [];
		if (!isObject(step)) {
			fail('must be an object');
			continue;
		}
		for (const field of Object.keys(step)) {
			if (!STEP_FIELDS.includes(field)) fail(`unknown field "${field}"`);
		}
		if (!step.title || typeof step.title !== 'string') fail('"title" is required');
		if (!step.comp || typeof step.comp !== 'string') fail('"comp" is required');
		else if (!names.comps.includes(step.comp)) fail(`comp "${step.comp}" is not registered`);
		if (step.submit !== undefined && !names.submits.includes(step.submit as string)) {
			fail(`submit "${step.submit}" is not registered`);
		}

		const follow = (field: string, target: unknown) => {
			if (exists(target)) targets[key].push(target as string);
			else fail(`${field}: unknown step "${target}"`);
		};
		const { next, resets } = step;
		if (next === undefined) lastSteps += 1;
		else if (typeof next === 'string') follow('next', next);
		else if (isObject(next) && isObject(next.to)) {
			for (const field of Object.keys(next)) {
				if (!['rule', 'to', 'else'].includes(field)) fail(`unknown field "next.${field}"`);
			}
			if (!names.rules.includes(next.rule as string)) {
				fail(`rule "${next.rule}" is not registered`);
			}
			for (const target of Object.values(next.to)) follow('next.to', target);
			if (next.else !== undefined) follow('next.else', next.else);
		} else fail('"next" must be a step id or { rule, to, else }');

		if (Array.isArray(resets)) {
			for (const target of resets) {
				if (!exists(target)) fail(`resets: unknown step "${target}"`);
			}
		} else if (resets !== undefined) fail('"resets" must be a list');
	}
	if (!lastSteps) errors.push('no last step: at least one step must have no "next"');

	const reachedFrom = (from: string[]) => {
		const seen = new Set(from);
		for (const key of seen) for (const target of targets[key]) seen.add(target);
		return seen;
	};
	if (exists(start)) {
		const reached = reachedFrom([start as string]);
		for (const key of Object.keys(steps)) {
			if (!reached.has(key)) errors.push(`step "${key}": cannot be reached from start`);
		}
	}
	for (const [key, step] of Object.entries(steps)) {
		if (isObject(step) && step.submit !== undefined && reachedFrom(targets[key]).has(key)) {
			errors.push(`step "${key}": a submit step cannot be in a loop`);
		}
	}
	return errors;
}
