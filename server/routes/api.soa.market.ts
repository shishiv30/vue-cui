/**
 * Market statistics SOA (MARKETSTATISTICS_API_DOMAIN). Fetch functions only, no router.
 * Contract: docs/api/marketstatistics.md.
 */
import config from '../soa/config.js';
import { fetchFromSoa } from '../controllers/realestate.js';

/**
 * Last 6 months for city, county, zip and neighborhood in one call. Returns null on error.
 * @param {object} ids - cityId, countyId, nbhdId (geoarea ids) and zipcode (5-digit postal code).
 * A missing id is sent as 0, which returns an empty list for that geo.
 */
export function getMarketData({ cityId, zipcode, nbhdId, countyId }: any) {
	const path = `/dpp-data3/${cityId || 0}/${zipcode || 0}/${nbhdId || 0}/${countyId || 0}/6`;
	return fetchFromSoa(config.marketStatisticsApiDomain, 'GET', path);
}
