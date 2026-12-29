/** Home value SOA (AVM_API_DOMAIN). Contract: docs/api/home-value.md. */
import { fail, ok, type Result } from '../../../helpers/types/result.js';
import type { HomeValue } from '../../../helpers/types/value.js';
import { requestSoa } from '../client.js';
import { searchTimeZoneByZipcode } from '../../utils/searchTimeZoneByZipcode.js';
import config from '../config.js';
import { searchListingAnswerById } from '../listing/api.js';
import { toHomeValue } from './map.js';

/**
 * The permission flag is on the listing, so it is read first: a home that may not be shown is
 * never asked for, and its number is never here. `not_found`: no value to show.
 */
export async function searchValueById(propertyId: string): Promise<Result<HomeValue>> {
	const listing = await searchListingAnswerById(propertyId);
	if (!listing.ok) return listing;
	if (listing.data?.permitAvm !== true) return fail('not_found');

	const raw = await requestSoa(config.avmApiDomain, 'GET', '/publicrecord/currentdata/propertyId', {
		query: { propertyId },
	});
	if (!raw.ok) return raw;
	const address = listing.data.address;
	const timeZone = searchTimeZoneByZipcode(address?.zipCode ?? address?.zipcode);
	const value = toHomeValue(raw.data, timeZone);
	return value ? ok(value) : fail('not_found');
}
