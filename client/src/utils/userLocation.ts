import { nearestGeo, type GeoIndex, type GeoItem } from '../../../helpers/geoQuery';
import type { Geo } from '../../../helpers/types/geo';
import { getJson } from './fetchJson';

/**
 * "Use my location": the browser Geolocation API (lat / lng only, asked on a user action), then
 * the places around it from `/api/geo/locate` (3 decimals), or offline the nearest centers of the
 * local geo index.
 * Only the nearest city's name is kept (sessionStorage); the point stays in memory for this page
 * ("near me" searches around it) and is never stored.
 */
const KEY = 'geo-canvas-user-city';
let point: { lat: number; lng: number } | null = null;

/** The user's point from the last `locateUser` on this page, or null. Memory only. */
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

export async function locateUser(
	index: GeoIndex,
): Promise<{ state: string; city: GeoItem } | null> {
	if (typeof navigator === 'undefined' || !navigator.geolocation) return null;
	const { latitude: lat, longitude: lng } = (await position()).coords;
	point = { lat, lng };
	const found = await getJson<{ city: Geo | null; best: Geo }>(
		`/api/geo/locate?lat=${lat.toFixed(3)}&lng=${lng.toFixed(3)}`,
	);
	const place = found && toItem(found.city ?? found.best);
	const near = place
		? { state: place.state, city: index.items.find((item) => item.path === place.path) || place }
		: index.items.length
			? nearestGeo(index, lat, lng)
			: null;
	if (near) sessionStorage.setItem(KEY, `${near.city.name} ${near.state}`);
	return near;
}

/** The city found by the last `locateUser` in this tab ("Austin TX"), for `findGeoOffline`. */
export function storedUserCity(): string {
	return (typeof sessionStorage !== 'undefined' && sessionStorage.getItem(KEY)) || '';
}
