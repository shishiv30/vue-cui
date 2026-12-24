/**
 * The one answer shape shared by the server and the browser (docs/integration/api/errors.md).
 * `ERROR_STATUS` is the only list of codes and their HTTP statuses.
 */
export const ERROR_STATUS = {
	invalid_input: 400,
	code_wrong: 400,
	code_expired: 400,
	wrong_login: 401,
	login_required: 401,
	not_allowed: 403,
	not_activated: 403,
	not_found: 404,
	already_exists: 409,
	use_google: 409,
	conflict: 409,
	too_many: 429,
	server_error: 500,
	unavailable: 503,
} as const;

export type ErrorCode = keyof typeof ERROR_STATUS;

export interface ResultError {
	code: ErrorCode;
	/** Set on the answer by the server; matches its log lines. */
	requestId?: string;
	/** Only for `invalid_input`. */
	fields?: Record<string, string>;
}

export type Result<T> = { ok: true; data: T } | { ok: false; error: ResultError };

export function ok<T>(data: T): Result<T> {
	return { ok: true, data };
}

export function fail(code: ErrorCode, fields?: Record<string, string>): Result<never> {
	return { ok: false, error: { code, ...(fields && { fields }) } };
}
