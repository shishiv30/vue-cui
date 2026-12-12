/**
 * POI SOA (POI_API_DOMAIN). Fetch functions only, no router. Contract: docs/api/poi.md.
 */
import config from '../config.js';
import { fetchFromSoa } from '../controllers/realestate.js';

/** Detail page default: restaurants, grocery stores, parks, cafes (helpers/poiCategories.ts). */
const CATEGORY_IDS = [2, 3, 5, 6];

/**
 * Places within `miles` (whole miles: upstream takes integers; max 10), sorted by distance.
 * Category ids beyond 2/3/5/6 and `perCategory` (N nearest per type) are local poi-service only.
 * Returns null on error.
 */
export function getNearbyPlaces(
	lat: number,
	lng: number,
	miles = 1,
	ids = CATEGORY_IDS,
	perCategory = 0,
) {
	const radius = Math.min(10, Math.max(1, Math.ceil(miles)));
	const query = perCategory ? `?perCategory=${perCategory}` : '';
	return fetchFromSoa(
		config.poiApiDomain,
		'GET',
		`/latlng/${lat},${lng}/radius/${radius}/categoryids/${ids.join(',')}/places${query}`,
	);
}
