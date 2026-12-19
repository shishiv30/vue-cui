/**
 * The one app event bus. Names are `event.namespace`; `emit('event')` calls every namespace,
 * `off('event.ns')` drops one namespace. Several names may be space-separated.
 */
import { logInfo } from './log';

type Handler = (...args: any[]) => void;

const DEFAULT_NAMESPACE = 'DEFAULT';
/** Names bound to real window events instead of the bus. */
const WINDOW_EVENTS = new Set(['click']);
const handlers: Record<string, Record<string, Handler[]>> = {};

function parse(names: string) {
	return names.split(' ').map((full) => {
		const [name, namespace = DEFAULT_NAMESPACE] = full.split('.');
		return { full, name, namespace };
	});
}

export function on(names: string, cb: Handler) {
	if (typeof cb !== 'function') return;
	for (const { name, namespace } of parse(names)) {
		((handlers[name] ||= {})[namespace] ||= []).push(cb);
		if (WINDOW_EVENTS.has(name)) window.addEventListener(name, cb);
	}
}

export function off(names: string) {
	for (const { name, namespace } of parse(names)) {
		const list = handlers[name]?.[namespace];
		if (!list) continue;
		if (WINDOW_EVENTS.has(name)) list.forEach((cb) => window.removeEventListener(name, cb));
		delete handlers[name][namespace];
	}
}

export function emit(names: string, data?: unknown) {
	const params = Array.isArray(data) ? data : [data];
	for (const { full, name, namespace } of parse(names)) {
		const byNamespace = handlers[name];
		const lists =
			namespace === DEFAULT_NAMESPACE
				? Object.values(byNamespace || {})
				: byNamespace?.[namespace] && [byNamespace[namespace]];
		if (!lists?.length) {
			logInfo(`event ${full} emitted, but no observer`);
			continue;
		}
		lists.forEach((list) => list.forEach((cb) => cb(...params)));
	}
}
