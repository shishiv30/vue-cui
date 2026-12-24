/**
 * Market statistics SOA (MARKETSTATISTICS_API_DOMAIN).
 * Contract: docs/api/marketstatistics.md.
 */
import { fetchFromSoa } from '../client.js';
import config from '../config.js';
import { vendorGeoIds } from '../ids/geo.js';
import { toMarket } from './map.js';

/**
 * Last 6 months for city, county, zip and neighborhood in one call. Returns null on error.
 * @param {object} place - a local geo record or a `searchGeoIdsByGeo` answer (see `vendorGeoIds`).
 * A missing id is sent as 0, which returns an empty list for that geo.
 */
export async function searchMarketByGeo(place: any) {
	const { cityId, zipcode, nbhdId, countyId } = vendorGeoIds(place);
	const path = `/dpp-data3/${cityId}/${zipcode}/${nbhdId}/${countyId}/6`;
	return toMarket(await fetchFromSoa(config.marketStatisticsApiDomain, 'GET', path));
}
