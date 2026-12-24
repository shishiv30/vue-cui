/** One call to the user service (users and leads): nothing of the request is logged. */
import { fail, type ErrorCode, type Result } from '../../../helpers/types/result.js';
import { requestSoa } from '../client.js';
import config from '../config.js';

export type CallOptions = {
	body?: object;
	query?: Record<string, string | number>;
	/** What an upstream status means for this call (`errors.ts`). */
	statuses?: Record<number, ErrorCode>;
};

/** `data` is the parsed answer; it may be null for an empty one. */
export async function callUserService(
	method: 'GET' | 'POST' | 'PUT' | 'DELETE',
	path: string,
	{ body, query, statuses }: CallOptions = {},
): Promise<Result<any>> {
	if (!config.userApiDomain) return fail('unavailable');
	return requestSoa(config.userApiDomain, method, path, {
		body,
		query,
		statuses,
		isPrivate: true,
	});
}
