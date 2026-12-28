/**
 * The wait before another code can be sent, kept in `localStorage` so it holds across tabs and
 * reloads. Browser only: during SSR, or with storage blocked, there is no lock.
 */
export const SEND_LOCK_SECONDS = 60;

const PREFIX = 'codeSent:';
const getStoreKey = (key: string) => `${PREFIX}${key}`;

/** Call after a successful send. `key` is the phone number or email address. */
export function startSendLock(key: string): void {
	try {
		// Sweep finished entries, so numbers and emails never read again do not stay.
		// Keys first: removing shifts the indexes.
		const keys = Array.from({ length: localStorage.length }, (_, i) => localStorage.key(i));
		for (const stored of keys) {
			if (stored?.startsWith(PREFIX)) getSendLockSeconds(stored.slice(PREFIX.length));
		}
		localStorage.setItem(getStoreKey(key), String(Date.now()));
	} catch {
		// storage blocked or full: no lock
	}
}

export function clearSendLock(key: string): void {
	try {
		localStorage.removeItem(getStoreKey(key));
	} catch {
		// storage blocked: nothing stored
	}
}

/** Whole seconds left, 0 when unlocked. A finished or bad entry is removed. */
export function getSendLockSeconds(key: string): number {
	try {
		const stored = localStorage.getItem(getStoreKey(key));
		if (stored === null) return 0;
		const age = Date.now() - Number(stored);
		// A negative age is a send time in the future: the clock changed.
		if (age >= 0 && age < SEND_LOCK_SECONDS * 1000) {
			return Math.ceil(SEND_LOCK_SECONDS - age / 1000);
		}
		clearSendLock(key);
	} catch {
		// storage blocked: no lock
	}
	return 0;
}
