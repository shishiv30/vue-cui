/**
 * Collects `track` events from the one event bus and sends them in batches to `/api/track`.
 * Emit: `emit('track', { component, event, data })`. Events: helpers/trackEvents.ts.
 */
import { on } from './event';
import { logInfo } from './log';
import { cleanEvent, type TrackEvent } from '../../../helpers/trackEvents';

const URL = '/api/track';
const BATCH = 20;
const DELAY_MS = 5000;
const TYPE = 'application/json';

/** `sendBeacon` survives leaving the page. A Blob carries the JSON type the server asks for. */
function send(body: string) {
	try {
		if (navigator.sendBeacon?.(URL, new Blob([body], { type: TYPE }))) return;
	} catch {
		// Some browsers refuse a JSON Blob: use fetch.
	}
	fetch(URL, {
		method: 'POST',
		headers: { 'Content-Type': TYPE },
		body,
		keepalive: true,
	}).catch(() => {});
}

/** Call once, in the client entry. Returns `flush`. */
export function installTracking() {
	let queue: TrackEvent[] = [];
	let timer: ReturnType<typeof setTimeout> | undefined;

	function flush() {
		clearTimeout(timer);
		timer = undefined;
		if (!queue.length) return;
		const events = queue;
		queue = [];
		send(JSON.stringify({ events }));
	}

	on('track.collector', (payload) => {
		const event = cleanEvent(payload);
		if (!event) {
			logInfo('track: unknown event', payload);
			return;
		}
		queue.push(event);
		if (queue.length >= BATCH) flush();
		else timer ??= setTimeout(flush, DELAY_MS);
	});
	document.addEventListener('visibilitychange', () => {
		if (document.visibilityState === 'hidden') flush();
	});
	window.addEventListener('pagehide', flush);
	return flush;
}
