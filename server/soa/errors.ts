/** The only place that reads upstream statuses (docs/integration/api/errors.md, "Mapping"). */
import { fail, type ErrorCode } from '../../helpers/types/result.js';
import { logStep } from '../utils/requestLog.js';

/** Statuses that mean the same for every upstream. */
const BY_STATUS: Record<number, ErrorCode> = {
	404: 'not_found',
	429: 'too_many',
};

/**
 * @param status - Upstream HTTP status; `undefined` for a network error or timeout.
 * @param overrides - What a status means for one call, for example `{ 401: 'wrong_login' }`.
 */
export function upstreamFailure(status?: number, overrides: Record<number, ErrorCode> = {}) {
	const code = status === undefined ? undefined : (overrides[status] ?? BY_STATUS[status]);
	if (!code) {
		// The status is in the step name: production logs drop the detail.
		logStep(`soa.unmappedStatus.${status ?? 'none'}`);
	}
	return fail(code ?? 'unavailable');
}
