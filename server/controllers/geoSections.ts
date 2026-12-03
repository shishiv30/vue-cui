// @ts-nocheck
/**
 * Below-fold geo sections, one call each, loaded when the section scrolls into view.
 * Input is geo info, never a listing id: `path` (a local geo path) or `lat` + `lng` (a point:
 * the open listing's address). A path uses only the upstream's native geo input: a section
 * that has none for the path's geo type returns null (the geo's default point is never used).
 * Contract: docs/api/geo-sections.md.
 */
import { logStep } from './realestate.js';
import { findGeoByPath, geoType, MARKET_GEO_TYPES } from '../../helpers/geo.js';
import { mapMarket } from '../../helpers/market.js';
import { mapSOADataListToCards } from '../../helpers/article.js';
import { mapAssignedSchools, mapCitySchools, mapPlaces } from '../../helpers/property.js';
import { getGeoData } from '../../data/index.js';
import {
	getNearbyForSaleHouseByLocation,
	getNearbySoldHouseByLocation,
} from '../routes/api.soa.property.js';
import { getNearbyPlaces } from '../routes/api.soa.poi.js';
import { getMarketData } from '../routes/api.soa.market.js';
import {
	getCitySchools,
	getGeoSchools,
	getNearbySchoolsByLocation,
} from '../routes/api.soa.school.js';

export type GeoSectionQuery = { path?: string; lat?: string; lng?: string; exclude?: string };

/** `{ geo, point }`: the local geo record (`path`) or the point (`lat` + `lng`), never both. */
function resolve(query: GeoSectionQuery) {
	if (query.path) {
		return { geo: findGeoByPath(String(query.path), getGeoData()), point: null };
	}
	const lat = Number(query.lat);
	const lng = Number(query.lng);
	return { geo: null, point: lat && lng ? { lat, lng } : null };
}

/** Path: city / zipcode / neighborhood top-rated schools (native). Point: its assigned schools. */
export async function getSchoolsSection(query: GeoSectionQuery) {
	const { geo, point } = resolve(query);
	let schools = null;
	if (geo?.type === geoType.city && geo.cityId) {
		schools = mapCitySchools(await getCitySchools(geo.cityId));
	} else if (geo?.type === geoType.zipcode && geo.zipcode) {
		schools = mapCitySchools(await getGeoSchools('zipcodes', geo.zipcode));
	} else if (geo?.type === geoType.neighborhood && geo.nbhdId) {
		schools = mapCitySchools(await getGeoSchools('neighborhoods', geo.nbhdId));
	} else if (point) {
		schools = mapAssignedSchools(await getNearbySchoolsByLocation(`${point.lat},${point.lng}`));
	}
	logStep('geoSection.schools', {
		path: query.path ?? null,
		type: geo?.type ?? 'point',
		found: !!schools,
	});
	return schools;
}

/** Places (POI) around the point: the upstream takes lat / lng only. */
export async function getPlacesSection(query: GeoSectionQuery) {
	const { point } = resolve(query);
	const places = point ? mapPlaces(await getNearbyPlaces(point.lat, point.lng)) : null;
	logStep('geoSection.places', { path: query.path ?? null, found: !!places });
	return places;
}

/** Homes for sale or sold around the point, without the `exclude` listing; none → null. */
export async function getHomesSection(query: GeoSectionQuery, status: 'sale' | 'sold') {
	const { point } = resolve(query);
	if (!point) {
		return null;
	}
	const raw =
		status === 'sold'
			? await getNearbySoldHouseByLocation({ ...point, size: 6 })
			: (await getNearbyForSaleHouseByLocation({ ...point, size: 7 }))?.listings;
	const others = (Array.isArray(raw) ? raw : []).filter(
		(item) => !query.exclude || item?.mlsPublicRecordAssociation?.id !== query.exclude,
	);
	const homes = mapSOADataListToCards(others).slice(0, 6);
	logStep('geoSection.homes', { path: query.path ?? null, status, count: homes.length });
	return homes.length ? homes : null;
}

/** Market of a city / zipcode / county / neighborhood path; anything else → null. */
export async function getMarketSection(query: GeoSectionQuery) {
	const { geo } = resolve(query);
	if (!geo || !MARKET_GEO_TYPES.includes(geo.type)) {
		return null;
	}
	const raw = await getMarketData({
		cityId: geo.cityId,
		zipcode: geo.type === geoType.zipcode ? geo.zipcode : 0,
		nbhdId: geo.nbhdId,
		countyId: geo.countyId,
	});
	const market = mapMarket(raw, geo, `/property/${geo.path}`);
	logStep('geoSection.market', { path: query.path, found: !!market });
	return market;
}
