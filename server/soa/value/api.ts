/** Home value SOA (AVM_API_DOMAIN). Contract: docs/api/home-value.md. */
import { fail, ok, type Result } from '../../../helpers/types/result.js';
import type { HomeValue } from '../../../helpers/types/value.js';
import { fetchFromSoa } from '../client.js';
import config from '../config.js';
import { upstreamFailure } from '../errors.js';
import { searchPropertyListingInfoById } from '../listing/api.js';
import { toHomeValue } from './map.js';

/**
 * The permission flag is on the listing, so it is read first: a home that may not be shown is
 * never asked for, and its number is never here. `not_found`: no value to show.
 */
export async function searchValueById(propertyId: string): Promise<Result<HomeValue>> {
	let failed: { status?: number } | null = null;
	const options = { onFail: (status?: number) => (failed = { status }) };
	const failure = () => upstreamFailure((failed as { status?: number } | null)?.status);

	const listing: any = await searchPropertyListingInfoById(propertyId, {}, options);
	if (failed) return failure();
	if (listing?.permitAvm !== true) return fail('not_found');

	const raw = await fetchFromSoa(
		config.avmApiDomain,
		'GET',
		'/publicrecord/currentdata/propertyId',
		{ query: { propertyId }, ...options },
	);
	if (failed) return failure();
	const value = toHomeValue(raw);
	return value ? ok(value) : fail('not_found');
}
