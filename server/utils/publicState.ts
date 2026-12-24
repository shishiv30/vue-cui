/** Server values the browser needs, added to the page state: the GA4 id and the flag treatments. */
import type { Response } from 'express';
import config from '../config.js';
import { CACHE_CONTROL } from './cacheControl.js';
import { split } from './split.js';

/** `state` unchanged when there is nothing to add (no GA id, no flags). */
export async function withPublicState(
	req: Parameters<typeof split.searchTreatmentsByRequest>[0],
	res: Pick<Response, 'set'>,
	state: object | undefined,
	flagSource = split,
) {
	const flags = await flagSource.searchTreatmentsByRequest(req);
	if (!config.gaId && !flags) return state;
	// Treatments differ by visitor: no shared cache may keep the page.
	if (flags) res.set('Cache-Control', CACHE_CONTROL.PRIVATE_PAGE);
	return { ...state, ...(config.gaId && { gaId: config.gaId }), ...(flags && { flags }) };
}
