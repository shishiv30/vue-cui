// @ts-nocheck
/**
 * Below-fold geo sections, one call each, loaded when the section scrolls into view.
 * Input is geo info, never a listing id: `path` (a local geo path) or `lat` + `lng` (a point:
 * the open listing's address). A path uses only the upstream's native geo input: a section
 * that has none for the path's geo type returns null (the geo's default point is never used).
 * Contract: docs/api/geo-sections.md.
 */
import { logStep } from '../utils/requestLog.js';
import { searchGeoByPath, geoType, MARKET_GEO_TYPES, milesBetween } from '../../helpers/geo.js';
import { mapMarket } from '../../helpers/market.js';
import { mapListingsToCards } from '../../helpers/article.js';
import { mapAssignedSchools, mapCitySchools } from '../../helpers/property.js';
import { getGeoData } from '../../data/index.js';
import { soa } from '../soa/index.js';
import { searchSchoolsByArea } from '../../helpers/schoolSearch.js';
import { searchSchoolsByPoint, searchSchoolsByState } from '../utils/schoolRows.js';
import type { SchoolRow } from '../../helpers/schoolSync.js';

export type GeoSectionQuery = { path?: string; lat?: string; lng?: string; exclude?: string };

/** `{ geo, point }`: the local geo record (`path`) or the point (`lat` + `lng`), never both. */
function searchGeoByQuery(query: GeoSectionQuery) {
	if (query.path) {
		return { geo: searchGeoByPath(String(query.path), getGeoData()), point: null };
	}
	const lat = Number(query.lat);
	const lng = Number(query.lng);
	return { geo: null, point: lat && lng ? { lat, lng } : null };
}

/** Top-rated public schools of an area (local packs), in the `mapCitySchools` input shape. */
function searchTopSchoolsByGeo(geo: any) {
	const name = geo.type === geoType.zipcode ? geo.zipcode : geo.city || geo.neighborhood || '';
	const area = {
		type: geo.type,
		name,
		state: geo.state,
		lat: Number(geo.lat),
		lng: Number(geo.lng),
	};
	const rows = searchSchoolsByArea(searchSchoolsByState(geo.state), area, {
		mode: ['public'],
		minRating: 1,
	});
	return {
		schools: rows.map((r) => ({
			name: r.name,
			level: r.level,
			districtName: r.district_name,
			rating: Number(r.rating) || 0,
		})),
	};
}

const ASSIGNED_LEVELS = ['elementary', 'middle', 'high'];
const ASSIGNED_MAX_MILES = 10;

/**
 * Nearest public school per level around a point (local packs), in the `mapAssignedSchools`
 * input shape. No attendance boundaries locally: the nearest stands in for the assigned one.
 */
function searchAssignedSchoolsByPoint(lat: number, lng: number) {
	const miles = (r: SchoolRow) => milesBetween(r, { lat, lng });
	const near = searchSchoolsByPoint(lat, lng).filter(
		(r) =>
			r.mode === 'public' &&
			Math.abs(Number(r.lat) - lat) < 0.2 &&
			Math.abs(Number(r.lng) - lng) < 0.25,
	);
	const assignedSchools = ASSIGNED_LEVELS.flatMap((level) => {
		const best = near
			.filter((r) => r.level === level)
			.map((r) => ({ r, d: miles(r) }))
			.filter((x) => x.d <= ASSIGNED_MAX_MILES)
			.sort((a, b) => a.d - b.d)[0];
		return best
			? [{ schoolName: best.r.name, level, distance: best.d, rating: Number(best.r.rating) || 0 }]
			: [];
	});
	return { assignedSchools };
}

/** Path: city / zipcode / neighborhood top-rated schools. Point: nearest school per level. */
export async function searchSchoolsSectionByGeo(query: GeoSectionQuery) {
	const { geo, point } = searchGeoByQuery(query);
	let schools = null;
	if (
		geo &&
		[geoType.city, geoType.zipcode, geoType.neighborhood].includes(geo.type) &&
		geo.state
	) {
		schools = mapCitySchools(searchTopSchoolsByGeo(geo));
	} else if (point) {
		schools = mapAssignedSchools(searchAssignedSchoolsByPoint(point.lat, point.lng));
	}
	logStep('geoSection.schools', {
		path: query.path ?? null,
		type: geo?.type ?? 'point',
		found: !!schools,
	});
	return schools;
}

/** Homes for sale or sold around the point, without the `exclude` listing; none → null. */
export async function searchHomesSectionByGeo(query: GeoSectionQuery, status: 'sale' | 'sold') {
	const { point } = searchGeoByQuery(query);
	if (!point) {
		return null;
	}
	const listings =
		status === 'sold'
			? await soa.listing.searchNearbySoldByPoint({ ...point, size: 6 })
			: await soa.listing.searchNearbyByPoint({ ...point, size: 7 });
	const others = listings.filter((item) => !query.exclude || item.propertyId !== query.exclude);
	const homes = mapListingsToCards(others).slice(0, 6);
	logStep('geoSection.homes', { path: query.path ?? null, status, count: homes.length });
	return homes.length ? homes : null;
}

/** Market of a city / zipcode / county / neighborhood path; anything else → null. */
export async function searchMarketSectionByGeo(query: GeoSectionQuery) {
	const { geo } = searchGeoByQuery(query);
	if (!geo || !MARKET_GEO_TYPES.includes(geo.type)) {
		return null;
	}
	const data = await soa.market.searchMarketByGeo(geo);
	const market = mapMarket(data, geo, `/property/${geo.path}`);
	logStep('geoSection.market', { path: query.path, found: !!market });
	return market;
}
