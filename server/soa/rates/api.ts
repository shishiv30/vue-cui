/** Rates SOA. */
import type { RateEstimate } from '../../../helpers/types/rates.js';
import { fail, type Result } from '../../../helpers/types/result.js';

export async function searchRateByState(
	state: string,
	years: number,
): Promise<Result<RateEstimate>> {
	// Missing: the rates service address, its auth and a recorded answer (APP-04).
	return fail('unavailable');
}
