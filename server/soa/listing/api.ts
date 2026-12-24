// @ts-nocheck
/** Property SOA calls. */
import { boundsAround } from '../../../helpers/schoolSearch.js';
import { KM_PER_MILE } from '../../../helpers/geo.js';
import { logStep } from '../../utils/requestLog.js';
import { fail, ok } from '../../../helpers/types/result.js';
import { upstreamFailure } from '../errors.js';
import { withSchool } from '../../utils/schoolPlace.js';
import { fetchFromSoa, requestSoa } from '../client.js';
import config from '../config.js';
import {
	fromSoaFilter,
	getSearchHousePayload,
	toAddress,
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

export async function searchPropertyByPath(queryParams = {}) {
	// Remap: path -> url for SOA /mlsPublicRecordAssociations/url
	const query = { ...queryParams };
	if (query.path !== undefined && query.url === undefined) {
		query.url = query.path;
		delete query.path;
	}
	return proxyToPropertyPath('GET', '/mlsPublicRecordAssociations/url', { query });
}

export async function searchPropertyHistoryById(prId, queryParams = {}) {
	if (!prId) {
		throw new Error('prId is required');
	}
	const query = { ...queryParams };
	delete query.prId;
	return proxyToPropertyPath('GET', `/properties/${encodeURIComponent(prId)}/histories`, { query });
}

export async function searchPropertyListingInfoById(propertyId, queryParams = {}) {
	if (!propertyId) {
		throw new Error('propertyId is required');
	}
	const query = { ...queryParams };
	delete query.propertyId;
	return proxyToPropertyPath('GET', getListingPathById(propertyId), { query });
}

const getListingPathById = (propertyId) =>
	`/properties/${encodeURIComponent(propertyId)}/primary-listing`;

/** The same answer as a `Result`, for callers that tell an outage from "not found". */
export async function searchListingAnswerById(propertyId) {
	return requestSoa(getPropertyApiDomain(), 'GET', getListingPathById(propertyId));
}

const SCHOOL_NEARBY_MILES = 5;

/* What the app calls: our words in, `helpers/types/listing.ts` out. null = the call failed. */

/** Listings of a geo. `filter`: our words (helpers/filter.ts). */
export async function searchListingsByGeo(geo, filter = null) {
	return toListingSearch(await searchHousesByGeo(geo, filter && toSoaFilter(filter)));
}

export async function searchListingById(propertyId) {
	return toListing(await searchPropertyListingInfoById(propertyId));
}

/** Where a listing is, `ok(null)` without a zipcode; a failure when the service is down. */
export async function searchPlaceById(propertyId) {
	const listing = await searchListingAnswerById(propertyId).catch(() => upstreamFailure());
	if (!listing.ok) return listing.error.code === 'not_found' ? ok(null) : listing;
	const raw = listing.data;
	const address = toAddress(raw?.address);
	const zipcode = String(address?.zipcode ?? '');
	return /^\d{5}$/.test(zipcode)
		? ok({ zipcode, state: address.state, city: address.city, street: address.street })
		: ok(null);
}

export async function searchHistoryById(propertyId) {
	return toHistory(await searchPropertyHistoryById(propertyId));
}

/** Homes for sale around a point (`lat`, `lng`, `size`). */
export async function searchNearbyByPoint(point) {
	return toListings((await searchNearbyHousesByPoint(point))?.listings);
}

export async function searchNearbySoldByPoint(point) {
	return toListings(await searchNearbySoldHousesByPoint(point));
}

/* Upstream fields in and out: for the public `/api/soa/property/*` routes. */

export async function searchHousesByGeo(geo, filter = null, query = {}) {
	if (geo?.type === 'school' && geo.schoolId) {
		const school = withSchool(geo);
		if (!school) {
			return { listings: [], totalCount: 0 };
		}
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
		return searchNearbyHousesByPoint({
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

export async function searchNearbyHousesByPoint(query = {}) {
	return proxyToPropertyPath('GET', '/listings/nearbysearch/v2', { query: withLocation(query) });
}

export async function searchNearbySoldHousesByPoint(query = {}) {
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
