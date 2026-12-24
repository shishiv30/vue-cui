/**
 * Market statistics SOA (MARKETSTATISTICS_API_DOMAIN). Fetch functions only.
 * Contract: docs/api/marketstatistics.md.
 */
import { fetchFromSoa } from '../client.js';
import config from '../config.js';
import { vendorGeoIds } from '../ids/geo.js';

/**
 * Last 6 months for city, county, zip and neighborhood in one call. Returns null on error.
 * @param {object} place - a local geo record or a `getGeoIds` answer (see `vendorGeoIds`).
 * A missing id is sent as 0, which returns an empty list for that geo.
 */
export function getMarketData(place: any) {
	const { cityId, zipcode, nbhdId, countyId } = vendorGeoIds(place);
	const path = `/dpp-data3/${cityId}/${zipcode}/${nbhdId}/${countyId}/6`;
	return fetchFromSoa(config.marketStatisticsApiDomain, 'GET', path);
}
