/** Dev-only console logging (http pages); no-ops in production. */

const DEV = typeof window !== 'undefined' && window.location.protocol === 'http:';

type Detail = unknown | (() => unknown);

function write(out: (...args: unknown[]) => void, message: unknown, detail?: Detail) {
	if (detail === undefined) out(message);
	else out(message, typeof detail === 'function' ? (detail as () => unknown)() : detail);
}

const noop = () => {};

export const logInfo: (message: unknown, detail?: Detail) => void = DEV
	? (message, detail) => write(console.info, message, detail)
	: noop;

export const logError: (message: unknown, detail?: Detail) => void = DEV
	? (message, detail) => write(console.error, message, detail)
	: noop;
