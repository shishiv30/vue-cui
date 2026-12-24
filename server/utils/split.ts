/**
 * The one Split adapter (docs/integration/platform/experiments.md). With `SPLIT_API_KEY` it loads
 * the optional SDK package; without it, treatments come from `data/split/local.json`. A missing,
 * slow or failing Split gives everyone the default.
 */
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import config from '../config.js';
import { SPLIT_FLAGS } from './splitFlags.js';

/** Flag name -> treatment. */
export type Flags = Record<string, string>;

/** Split's "no answer"; the app treats it as off. */
export const DEFAULT_TREATMENT = 'control';
const TIMEOUT_MS = 300;
/** Not a dependency yet: a variable name keeps build and type check independent of it. */
const PACKAGE: string = '@splitsoftware/splitio';
const LOCAL_FILE = fileURLToPath(new URL('../../data/split/local.json', import.meta.url));

/** An Express request; only our session field is read. */
type SplitRequest = object;
type AnonymousSession = { anonymousId?: string };

type SplitOptions = {
	apiKey?: () => string;
	flags?: readonly string[];
	load?: () => Promise<any>;
	localFile?: string;
	timeoutMs?: number;
};

export function createSplit({
	apiKey = () => config.splitApiKey,
	flags = SPLIT_FLAGS,
	load = () => import(/* @vite-ignore */ PACKAGE),
	localFile = LOCAL_FILE,
	timeoutMs = TIMEOUT_MS,
}: SplitOptions = {}) {
	let client: any = null;
	let starting: Promise<void> | null = null;
	let local: Flags | null = null;
	let warned = false;
	const perRequest = new WeakMap<object, Promise<Flags | null>>();

	/** Once per process. Never the error message: it may hold the key. */
	function warn(reason: string) {
		if (warned) return;
		warned = true;
		console.warn(`[split] ${reason}: every flag uses its default`);
	}

	/** Resolves when the SDK is ready or cannot start. */
	function start() {
		return (starting ??= (async () => {
			try {
				const sdk = await load();
				const SplitFactory = sdk.SplitFactory ?? sdk.default?.SplitFactory;
				const next = SplitFactory({ core: { authorizationKey: apiKey() } }).client();
				await new Promise<void>((resolve) => next.on(next.Event.SDK_READY, () => resolve()));
				client = next;
			} catch {
				warn('SDK not available');
			}
		})());
	}

	async function ready() {
		if (client) return true;
		let timer: ReturnType<typeof setTimeout> | undefined;
		await Promise.race([
			start(),
			new Promise<void>((resolve) => {
				timer = setTimeout(resolve, timeoutMs);
			}),
		]);
		clearTimeout(timer);
		if (!client) warn('not ready');
		return !!client;
	}

	function localTreatments(): Flags {
		if (!local) {
			try {
				local = JSON.parse(readFileSync(localFile, 'utf8')) as Flags;
			} catch {
				local = {};
			}
		}
		return local;
	}

	async function evaluate(req: SplitRequest) {
		const result: Flags = Object.fromEntries(flags.map((flag) => [flag, DEFAULT_TREATMENT]));
		if (!apiKey()) {
			const set = localTreatments();
			for (const flag of flags) if (set[flag]) result[flag] = set[flag];
			return result;
		}
		// No session (bots): default. The id is our own, never the session id (a secret).
		const { session } = req as { session?: AnonymousSession };
		if (!session || !(await ready())) return result;
		try {
			const key = (session.anonymousId ||= randomUUID());
			Object.assign(result, client.getTreatments(key, [...flags]));
		} catch {
			warn('evaluation failed');
		}
		return result;
	}

	return {
		/** Call at startup, so the first visitors do not wait for the SDK. */
		warm() {
			if (flags.length && apiKey()) void start();
		},
		/** One evaluation per request. `null` when no flag is defined. */
		searchTreatmentsByRequest(req: SplitRequest): Promise<Flags | null> {
			if (!flags.length) return Promise.resolve(null);
			let found = perRequest.get(req);
			if (!found) perRequest.set(req, (found = evaluate(req)));
			return found;
		},
	};
}

export const split = createSplit();
