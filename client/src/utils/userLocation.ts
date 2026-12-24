import { searchNearestGeoByPoint, type GeoIndex, type GeoItem } from '../../../helpers/geoQuery';
import type { Geo } from '../../../helpers/types/geo';
import { getResult } from './fetchJson';
import { loadStateBoundaries, searchStateByPoint } from './stateBoundary';

/**
 * "Use my location": the browser Geolocation API (lat / lng only, asked on a user action), then
 * the places around it from `/api/geo/locate` (3 decimals), or offline the state from the cached
 * state shapes and its nearest center in the local geo index.
 * Only the nearest city's name is kept (sessionStorage); the point stays in memory for this page
 * ("near me" searches around it) and is never stored.
 */
const KEY = 'geo-canvas-user-city';
let point: { lat: number; lng: number } | null = null;

/** The user's point from the last `searchUserCity` on this page, or null. Memory only. */
export const userPoint = () => point;

function position(): Promise<GeolocationPosition> {
	return new Promise((resolve, reject) =>
		navigator.geolocation.getCurrentPosition(resolve, reject, {
			timeout: 10_000,
			maximumAge: 600_000,
		}),
	);
}

/** The city the user is in (outside every city: the zip or county), as a search item. */
function toItem(geo: Geo): GeoItem {
	return {
		type: geo.type as GeoItem['type'],
		name: geo.city || geo.county || geo.state,
		state: geo.state,
		path: geo.path,
		lat: geo.lat!,
		lng: geo.lng!,
		population: 0,
		parent: '',
		words: [],
	};
}

/**
 * The place around a point: `/api/geo/locate` (3 decimals). Its "not found" (outside the US) is
 * final. With no answer: the nearest center inside the point's state, else the state itself.
 */
export async function searchGeoItemByPoint(
	index: GeoIndex,
	lat: number,
	lng: number,
): Promise<GeoItem | null> {
	const found = await getResult<{ city: Geo | null; best: Geo }>(
		`/api/geo/locate?lat=${lat.toFixed(3)}&lng=${lng.toFixed(3)}`,
	);
	if (found.ok) {
		const place = toItem(found.data.city ?? found.data.best);
		return index.items.find((item) => item.path === place.path) || place;
	}
	if (found.error.code === 'not_found') return null;
	const cached = await loadStateBoundaries();
	const state = searchStateByPoint(lat, lng)?.state;
	// The shapes are here and no state holds the point: outside the US.
	if (cached && !state) return null;
	return (
		searchNearestGeoByPoint(index, lat, lng, state)?.city ||
		index.items.find((item) => item.type === 'state' && item.state === state) ||
		null
	);
}

export async function searchUserCity(
	index: GeoIndex,
): Promise<{ state: string; city: GeoItem } | null> {
	if (typeof navigator === 'undefined' || !navigator.geolocation) return null;
	const { latitude: lat, longitude: lng } = (await position()).coords;
	const city = await searchGeoItemByPoint(index, lat, lng);
	// Outside the US nothing searches around the point.
	point = city ? { lat, lng } : null;
	const near = city && { state: city.state, city };
	if (near) sessionStorage.setItem(KEY, `${near.city.name} ${near.state}`);
	return near;
}

/** The city found by the last `searchUserCity` in this tab ("Austin TX"), for `searchGeoByTextOffline`. */
export function storedUserCity(): string {
	return (typeof sessionStorage !== 'undefined' && sessionStorage.getItem(KEY)) || '';
}
