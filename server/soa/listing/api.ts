// @ts-nocheck
/** Property SOA calls. */
import { boundsAround } from '../../../helpers/schoolSearch.js';
import { KM_PER_MILE, geoSlug } from '../../../helpers/geo.js';
import { logStep } from '../../utils/requestLog.js';
import { getLocalSchool } from '../../utils/schoolRows.js';
import { fetchFromSoa } from '../client.js';
import config from '../config.js';
import {
	fromSoaFilter,
	getSearchHousePayload,
	toHistory,
	toListing,
	toListings,
	toListingSearch,
	toSoaFilter,
	withLocation,
} from './map.js';

export { fromSoaFilter };

function getPropertyApiDomain() {
	if (!config.propertyApiDomain) {
		throw new Error('PROPERTY_API_DOMAIN is not configured');
	}
	return config.propertyApiDomain;
}

export async function getPropertyByPath(queryParams = {}) {
	// Remap: path -> url for SOA /mlsPublicRecordAssociations/url
	const query = { ...queryParams };
	if (query.path !== undefined && query.url === undefined) {
		query.url = query.path;
		delete query.path;
	}
	return proxyToPropertyPath('GET', '/mlsPublicRecordAssociations/url', { query });
}

export async function getPropertyHistoryById(prId, queryParams = {}) {
	if (!prId) {
		throw new Error('prId is required');
	}
	const query = { ...queryParams };
	delete query.prId;
	return proxyToPropertyPath('GET', `/properties/${encodeURIComponent(prId)}/histories`, { query });
}

export async function getPropertyListingInfoById(propertyId, queryParams = {}) {
	if (!propertyId) {
		throw new Error('propertyId is required');
	}
	const query = { ...queryParams };
	delete query.propertyId;
	return proxyToPropertyPath(
		'GET',
		`/properties/${encodeURIComponent(propertyId)}/primary-listing`,
		{
			query,
		},
	);
}

const SCHOOL_NEARBY_MILES = 5;

/* What the app calls: our words in, `helpers/types/listing.ts` out. null = the call failed. */

/** Listings of a geo. `filter`: our words (helpers/filter.ts). */
export async function search(geo, filter = null) {
	return toListingSearch(await searchHouseBySoa(geo, filter && toSoaFilter(filter)));
}

export async function getListing(propertyId) {
	return toListing(await getPropertyListingInfoById(propertyId));
}

export async function getHistory(propertyId) {
	return toHistory(await getPropertyHistoryById(propertyId));
}

/** Homes for sale around a point (`lat`, `lng`, `size`). */
export async function getNearby(point) {
	return toListings((await getNearbyForSaleHouseByLocation(point))?.listings);
}

export async function getNearbySold(point) {
	return toListings(await getNearbySoldHouseByLocation(point));
}

/* Upstream fields in and out: for the public `/api/soa/property/*` routes. */

export async function searchHouseBySoa(geo, filter = null, query = {}) {
	if (geo?.type === 'school' && geo.schoolId) {
		// Our school ids are 7 digits (helpers/schoolId.ts); anything else matches no school.
		if (!/^\d+$/.test(String(geo.schoolId))) {
			return { listings: [], totalCount: 0 };
		}
		// Local school packs only (data/schools/<st>.csv); the boundary key is guessed below.
		const school = getLocalSchool(geo.schoolId, geo.state);
		if (school) logStep('school.local', { schoolId: school.id });
		if (!school?.id) {
			return { listings: [], totalCount: 0 };
		}
		if (!geo.schoolName && school.name) {
			geo.schoolName = school.name;
		}
		// For the page: the point of interest (pin, title) and its boundary key (boundaryId).
		const poiLat = Number(school.location?.lat);
		const poiLng = Number(school.location?.lon);
		if (Number.isFinite(poiLat) && Number.isFinite(poiLng)) {
			geo.poi = {
				name: school.name || '',
				lat: poiLat,
				lng: poiLng,
				rating: Number(school.rating) || 0,
				level: school.level || '',
				districtName: school.districtName || '',
				type: school.type || '',
			};
		}
		// No boundaryId from SOA: guess the boundary key from the name (school-<name>-<st>-p-<id>).
		// The boundary service answers 404 when there is none, so the map just shows no boundary.
		geo.poiBoundaryKey =
			school.boundaryId ||
			`school-${geoSlug(school.name)}-${geoSlug(geo.state)}-p-${geoSlug(school.id || geo.schoolId)}`;
		// No attendance boundary (charter, private): homes within SCHOOL_NEARBY_MILES of the school.
		// A STATE search with a lat/lng box is a pure box search (verified on nearbysearch/v2).
		if (!school.boundaryId) {
			const lat = Number(school.location?.lat);
			const lng = Number(school.location?.lon);
			if (!Number.isFinite(lat) || !Number.isFinite(lng) || !school.state) {
				return { listings: [], totalCount: 0 };
			}
			const [minLat, minLng, maxLat, maxLng] = boundsAround(
				lat,
				lng,
				SCHOOL_NEARBY_MILES * KM_PER_MILE,
			);
			const body = getSearchHousePayload(geo, filter);
			Object.assign(body, {
				input: String(school.state),
				searchType: 'STATE',
				minLat,
				maxLat,
				minLng,
				maxLng,
				fromMapSearch: true,
			});
			logStep('school.nearby', { schoolId: school.id, miles: SCHOOL_NEARBY_MILES });
			return proxyToPropertyPath('POST', '/listings/nearbysearch/v2', { body, query });
		}
		const body = getSearchHousePayload(geo, filter);
		body.input = String(geo.schoolId);
		body.searchType = 'SCHOOL';
		body.schoolRequest = [
			{
				schoolId: String(school.id),
				schoolBoundaryId: school.boundaryId,
			},
		];
		return proxyToPropertyPath('POST', '/listings/schools/v2', {
			body,
			query,
		});
	}
	const body = getSearchHousePayload(geo, filter);
	const lat = Number(geo?.lat);
	const lng = Number(geo?.lng);
	if (!body.input && Number.isFinite(lat) && Number.isFinite(lng)) {
		return getNearbyForSaleHouseByLocation({
			lat,
			lng,
			...(filter && typeof filter === 'object' ? filter : {}),
			...query,
		});
	}
	return proxyToPropertyPath('POST', '/listings/nearbysearch/v2', {
		body,
		query,
	});
}

export async function getNearbyForSaleHouseByLocation(query = {}) {
	return proxyToPropertyPath('GET', '/listings/nearbysearch/v2', { query: withLocation(query) });
}

export async function getNearbySoldHouseByLocation(query = {}) {
	return proxyToPropertyPath('GET', '/listings/nearbysoldsearch', { query: withLocation(query) });
}

async function proxyToPropertyPath(method, path, overrides = {}) {
	const domain = getPropertyApiDomain();
	const options = {
		query: overrides.query ?? {},
		...(overrides.body !== undefined && { body: overrides.body }),
	};
	return fetchFromSoa(domain, method, path, options);
}
