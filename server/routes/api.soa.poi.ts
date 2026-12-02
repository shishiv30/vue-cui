/**
 * POI SOA (POI_API_DOMAIN). Fetch functions only, no router. Contract: docs/api/poi.md.
 */
import config from '../config.js';
import { fetchFromSoa } from '../controllers/realestate.js';

/** Restaurants, grocery stores, parks, cafes. */
const CATEGORY_IDS = '2,3,5,6';

/** Places within 1 mile (integer miles only), sorted by distance. Returns null on error. */
export function getNearbyPlaces(lat: number, lng: number) {
	return fetchFromSoa(
		config.poiApiDomain,
		'GET',
		`/latlng/${lat},${lng}/radius/1/categoryids/${CATEGORY_IDS}/places`,
	);
}
