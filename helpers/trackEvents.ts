/**
 * The one list of tracked events and the `data` keys each may carry
 * (docs/integration/platform/tracking.md). The browser and the server both use it.
 * Never add a key that can hold email, phone, name, address, answers, amounts or search text.
 */
const WORKFLOW_KEYS = ['id', 'version', 'step'];

/** `keys`: the `data` an event may carry. `ga`: its name in GA4. */
export const TRACK_EVENTS: Record<string, { keys: string[]; ga: string }> = {
	workflow_start: { keys: WORKFLOW_KEYS, ga: 'workflow_start' },
	workflow_step: { keys: WORKFLOW_KEYS, ga: 'workflow_step' },
	workflow_back: { keys: WORKFLOW_KEYS, ga: 'workflow_back' },
	workflow_done: { keys: WORKFLOW_KEYS, ga: 'workflow_done' },
	lead_send: { keys: ['type'], ga: 'generate_lead' },
	/** `method`: `password`, `code_email`, `code_phone` or `link`; `email` for a sign-up. */
	sign_in: { keys: ['method'], ga: 'login' },
	sign_up: { keys: ['method'], ga: 'sign_up' },
	favorite_add: { keys: [], ga: 'add_to_wishlist' },
	favorite_remove: { keys: [], ga: 'favorite_remove' },
	search_save: { keys: [], ga: 'search_save' },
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
	for (const key of TRACK_EVENTS[event].keys) {
		const value = source[key];
		if (isValue(value)) kept[key] = value;
	}
	return {
		...(typeof component === 'string' && NAME.test(component) && { component }),
		event,
		data: kept,
	};
}
