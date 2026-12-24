/**
 * The one list of tracked events and the `data` keys each may carry
 * (docs/integration/platform/tracking.md). The browser and the server both use it.
 * Never add a key that can hold email, phone, name, address, answers, amounts or search text.
 */
const WORKFLOW_KEYS = ['id', 'version', 'step'];

export const TRACK_EVENTS: Record<string, string[]> = {
	workflow_start: WORKFLOW_KEYS,
	workflow_step: WORKFLOW_KEYS,
	workflow_back: WORKFLOW_KEYS,
	workflow_done: WORKFLOW_KEYS,
	lead_send: ['type'],
	/** `method`: `password`, `code_email`, `code_phone` or `link`. */
	sign_in: ['method'],
	sign_up: ['method'],
	favorite_add: [],
	favorite_remove: [],
	search_save: [],
};

export interface TrackEvent {
	component?: string;
	event: string;
	data: Record<string, string | number | boolean>;
}

/** A code name such as a step id: not a sentence, an email or a phone number. */
const NAME = /^[a-z][\w-]{0,63}$/i;
const MAX_NUMBER = 1_000_000;

function isValue(value: unknown): value is string | number | boolean {
	if (typeof value === 'string') return NAME.test(value);
	if (typeof value === 'number') {
		return Number.isInteger(value) && value >= 0 && value <= MAX_NUMBER;
	}
	return typeof value === 'boolean';
}

/** The event with only what the list allows, or `null` for an unknown event. */
export function cleanEvent(input: unknown): TrackEvent | null {
	const { component, event, data } = (input || {}) as Record<string, unknown>;
	if (typeof event !== 'string' || !Object.hasOwn(TRACK_EVENTS, event)) return null;
	const source = (data || {}) as Record<string, unknown>;
	const kept: TrackEvent['data'] = {};
	for (const key of TRACK_EVENTS[event]) {
		const value = source[key];
		if (isValue(value)) kept[key] = value;
	}
	return {
		...(typeof component === 'string' && NAME.test(component) && { component }),
		event,
		data: kept,
	};
}
