import geoip from 'geoip-lite';
import {
	searchGeoByPath,
	geoDistance,
	geoType,
	getCityPath,
	getGeoCityByCityState,
} from '../helpers/geo.js';
import { searchNearestGeoByPoint, type GeoIndex } from './geoQuery.js';
import { getGeoIndex } from './geoIndex.js';
import { getGeoData } from '../data/index.js';

/** Skip cities farther than this (degrees, ~50 miles at mid-latitudes). */
const MAX_CITY_DISTANCE_DEG = 0.75;

export function normalizeClientIp(ip: any) {
	if (!ip) {
		return '';
	}
	return String(ip)
		.replace(/^::ffff:/i, '')
		.split(',')[0]
		.trim();
}

/**
 * Closest city center (`searchNearestGeoByPoint`) within MAX_CITY_DISTANCE_DEG, or null.
 *
 * @param index - search index; default the server's (`getGeoIndex`)
 * @param state - only cities of this state, so a border point does not cross into the next one
 */
export function searchNearestCityByPoint(
	lat: any,
	lng: any,
	index?: GeoIndex | null,
	state?: string,
) {
	const search = index || getGeoIndex();
	const city = search && searchNearestGeoByPoint(search, lat, lng, state)?.city;
	if (!city || geoDistance({ lat, lng }, city) > MAX_CITY_DISTANCE_DEG) {
		return null;
	}
	// The index names a renamed twin `Lakeside Kern`; the city itself is `Lakeside`.
	const record = searchGeoByPath(city.path, getGeoData());
	return {
		type: geoType.city,
		city: record?.city || city.name,
		state: city.state,
		path: city.path,
		lat: city.lat,
		lng: city.lng,
	};
}

/**
 * The IP's point when its city name is not one of ours: the boundary there may name a better city
 * than the name does. Null otherwise (also with no city name: that point is only the country's).
 */
export function searchUnknownCityPointByIpInfo(info: any) {
	const [lat, lng] = info?.ll ?? [];
	if (!info?.city || !info.region || !Number.isFinite(lat) || !Number.isFinite(lng)) {
		return null;
	}
	return searchGeoByPath(getCityPath(info.city, info.region), getGeoData()) ? null : { lat, lng };
}

export const searchUnknownCityPointByIp = (ip: any) =>
	searchUnknownCityPointByIpInfo(geoip.lookup(normalizeClientIp(ip)));

export function searchCityByIp(ip: any, index?: GeoIndex | null) {
	const ipInfo = geoip.lookup(normalizeClientIp(ip));
	if (!ipInfo) {
		return null;
	}
	if (ipInfo.city && ipInfo.region) {
		const geo = getGeoCityByCityState(ipInfo.city, ipInfo.region);
		if (geo) {
			return geo;
		}
	}
	const lat = Number(ipInfo.ll?.[0]);
	const lng = Number(ipInfo.ll?.[1]);
	if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
		return null;
	}
	const state = ipInfo.country === 'US' ? ipInfo.region || undefined : undefined;
	const nearest = searchNearestCityByPoint(lat, lng, index, state);
	if (nearest) {
		return nearest;
	}
	return {
		type: geoType.city,
		lat,
		lng,
	};
}
