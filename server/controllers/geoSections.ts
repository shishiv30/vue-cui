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
import { mapAssignedSchools, mapCitySchools } from '../../helpers/property.js';
import { getGeoData } from '../../data/index.js';
import {
	getNearbyForSaleHouseByLocation,
	getNearbySoldHouseByLocation,
} from '../routes/api.soa.property.js';
import { getMarketData } from '../routes/api.soa.market.js';
import { searchSchools } from '../../helpers/schoolSearch.js';
import { allSchoolRows, schoolsOfState } from '../utils/schoolRows.js';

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

/** Top-rated public schools of an area (local packs), in the `mapCitySchools` input shape. */
function topSchools(geo: any) {
	const name = geo.type === geoType.zipcode ? geo.zipcode : geo.city || geo.neighborhood || '';
	const area = {
		type: geo.type,
		name,
		state: geo.state,
		lat: Number(geo.lat),
		lng: Number(geo.lng),
	};
	const rows = searchSchools(schoolsOfState(geo.state), area, { mode: ['public'], minRating: 1 });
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
const KM_PER_MILE = 1.609344;

/**
 * Nearest public school per level around a point (local packs), in the `mapAssignedSchools`
 * input shape. No attendance boundaries locally: the nearest stands in for the assigned one.
 */
function nearestSchools(lat: number, lng: number) {
	const rad = Math.PI / 180;
	const miles = (r: any) => {
		const h =
			Math.sin(((Number(r.lat) - lat) * rad) / 2) ** 2 +
			Math.cos(lat * rad) *
				Math.cos(Number(r.lat) * rad) *
				Math.sin(((Number(r.lng) - lng) * rad) / 2) ** 2;
		return (2 * 6371 * Math.asin(Math.min(1, Math.sqrt(h)))) / KM_PER_MILE;
	};
	const near = allSchoolRows().filter(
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
export async function getSchoolsSection(query: GeoSectionQuery) {
	const { geo, point } = resolve(query);
	let schools = null;
	if (
		geo &&
		[geoType.city, geoType.zipcode, geoType.neighborhood].includes(geo.type) &&
		geo.state
	) {
		schools = mapCitySchools(topSchools(geo));
	} else if (point) {
		schools = mapAssignedSchools(nearestSchools(point.lat, point.lng));
	}
	logStep('geoSection.schools', {
		path: query.path ?? null,
		type: geo?.type ?? 'point',
		found: !!schools,
	});
	return schools;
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
