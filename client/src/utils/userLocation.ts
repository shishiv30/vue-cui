import { nearestGeo, type GeoIndex, type NearestGeo } from '../../../helpers/geoQuery';

/**
 * "Use my location": the browser Geolocation API (lat / lng only, asked on a user action), then
 * the nearest geos from the local geo index, or `/api/geo/nearest` before the index is synced.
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

export async function locateUser(index: GeoIndex): Promise<NearestGeo | null> {
	if (typeof navigator === 'undefined' || !navigator.geolocation) return null;
	const { latitude: lat, longitude: lng } = (await position()).coords;
	point = { lat, lng };
	const near =
		(index.items.length ? nearestGeo(index, lat, lng) : null) ||
		(await fetch(`/api/geo/nearest?lat=${lat.toFixed(3)}&lng=${lng.toFixed(3)}`)
			.then((r) => (r.ok ? r.json() : null))
			.catch(() => null));
	if (near) sessionStorage.setItem(KEY, `${near.city.name} ${near.state}`);
	return near;
}

/** The city found by the last `locateUser` in this tab ("Austin TX"), for `findGeoOffline`. */
export function storedUserCity(): string {
	return (typeof sessionStorage !== 'undefined' && sessionStorage.getItem(KEY)) || '';
}
