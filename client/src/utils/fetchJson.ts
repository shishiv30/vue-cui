import { ERROR_STATUS, fail, ok, type ErrorCode, type Result } from '../../../helpers/types/result';

/** GET (or `init`) a JSON endpoint. Network error, non-2xx or bad JSON: `null`. */
export async function getJson<T>(url: string, init?: RequestInit): Promise<T | null> {
	try {
		const res = await fetch(url, init);
		return res.ok ? ((await res.json()) as T) : null;
	} catch {
		return null;
	}
}

/** The status of an answer without our error shape (a proxy page, for example). */
const BY_STATUS: Record<number, ErrorCode> = {
	404: 'not_found',
	429: 'too_many',
	500: 'server_error',
};

/** Like `getJson`, but says why it failed. Offline: `unavailable`. */
export async function getResult<T>(url: string, init?: RequestInit): Promise<Result<T>> {
	let res: Response;
	try {
		res = await fetch(url, init);
	} catch {
		return fail('unavailable');
	}
	const body = res.status === 204 ? undefined : await res.json().catch(() => null);
	if (res.ok) {
		return body === null ? fail('server_error') : ok(body as T);
	}
	const error = body?.error;
	if (error && Object.hasOwn(ERROR_STATUS, error.code)) {
		return { ok: false, error };
	}
	return fail(BY_STATUS[res.status] ?? 'unavailable');
}

/** POST `body` as JSON to one of our `/api` routes. */
export function postJson<T>(url: string, body: unknown = {}, init?: RequestInit) {
	return getResult<T>(url, {
		...init,
		method: 'POST',
		headers: { ...init?.headers, 'Content-Type': 'application/json' },
		body: JSON.stringify(body),
	});
}
