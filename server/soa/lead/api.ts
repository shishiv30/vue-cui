/** Lead SOA (user service). Contract: docs/api/user.md, not verified on a live server. */
import type { Lead } from '../../../helpers/types/lead.js';
import { ok, type Result } from '../../../helpers/types/result.js';
import { callUserService } from '../user/call.js';
import { toSoaLead } from './map.js';

export async function sendLead(lead: Lead): Promise<Result<void>> {
	const result = await callUserService('POST', '/hotleads', {
		body: toSoaLead(lead),
		statuses: { 400: 'unavailable' },
	});
	return result.ok ? ok(undefined) : result;
}
