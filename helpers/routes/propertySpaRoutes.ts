import { cleanGeoPath } from '../geo.js';
/**
 * Shared property SPA URL patterns for server routes and client Router.
 * Sitemap, detail, map, and geo HTML are Vue SSR. These patterns classify those URLs.
 */

export const PROPERTY_SEG = {
	STATE: '[a-z]{2}',
	ZIP_OR_SLUG: '[0-9a-z-]+',
	GUID: '[0-9a-z-]+',
	GEO_SLUG: '[^/]+',
	MAP_COORD: '@[^/]+,[^/]+',
	/** Tail after /property for geo catch-all (slugs, map coords, underscores). */
	GEO_TAIL: '[/0-9a-zA-Z_@.,\\-]+',
};

const { STATE, GEO_SLUG, MAP_COORD, GEO_TAIL } = PROPERTY_SEG;

/** Trends place: a city, a zip, or `<city>/<neighborhood>` (same slugs as the geo search). */
const TRENDS_PLACE = '[^/@]+(?:/[^/@]+)?';

/** Search is `/property/<geoPath>[/sold|/rentals]`. A listing is `/property/detail_<propertyId>`. */
export const PROPERTY_SPA_ROUTES = {
	trends: {
		source: `^/property/trends/(${STATE})/(${TRENDS_PLACE})/?$`,
		paramNames: ['state', 'place'],
	},
	map: {
		// optional point of interest after the city: `/property/tx/austin/4805887_school/@lat,lng`
		source: `^/property/(${STATE})(?:/(${GEO_SLUG}))?(?:/([^/@]+_school))?(?:/(sold|rentals))?/(${MAP_COORD})/?$`,
		paramNames: ['state', 'geoSlug', 'poi', 'status', 'coords'],
	},
	geo: {
		source: `^/property(${GEO_TAIL})/?$`,
		paramNames: ['tail'],
	},
};

/** Match order: trends, map, then geo. Listing id is the `id` query, not a path segment. */
export const PROPERTY_SPA_ROUTE_ORDER = ['trends', 'map', 'geo'];

const DEFAULT_FLAGS = 'i';

/**
 * @see docs/routes-reference.md (map: property-spa-routes)
 * @param {'trends' | 'map' | 'geo'} id
 * @param {string} [flags]
 * @returns {RegExp}
 */
export function createPropertySpaRegExp(id: any, flags = DEFAULT_FLAGS) {
	const route = (PROPERTY_SPA_ROUTES as Record<string, any>)[id];
	if (!route) {
		throw new Error(`Unknown property SPA route id: ${id}`);
	}
	return new RegExp(route.source, flags);
}

/**
 * @param {string} pathname
 * @param {string} [flags]
 * @returns {{ id: string, params: Record<string, string> } | null}
 */
export function matchPropertySpaRoute(pathname: any, flags = DEFAULT_FLAGS) {
	if (!pathname) {
		return null;
	}
	for (const id of PROPERTY_SPA_ROUTE_ORDER) {
		const route = (PROPERTY_SPA_ROUTES as Record<string, any>)[id];
		const reg = new RegExp(route.source, flags);
		const match = pathname.match(reg);
		if (!match) {
			continue;
		}
		/** @type {Record<string, string>} */
		const params: Record<string, string> = {};
		route.paramNames.forEach((name: any, index: any) => {
			params[name] = match[index + 1];
		});
		return { id, params };
	}
	return null;
}

/**
 * Which server-side regex would match first (detail and geo only; map uses geo on server).
 * @param {string} pathname
 * @param {string} [flags]
 * @returns {'detail' | 'geo' | null}
 */
export function matchPropertySpaServerRoute(pathname: any, flags = DEFAULT_FLAGS) {
	if (createPropertySpaRegExp('geo', flags).test(pathname)) {
		return 'geo';
	}
	return null;
}

export function listingIdFromPath(pathname: string) {
	const match = String(pathname || '').match(/\/detail_([^/]+)\/?$/i);
	return match ? decodeURIComponent(match[1]) : '';
}

/** Geo part of a property path: `/property/ca/sf/detail_1` → `ca/sf`. */
export function geoPathFromPath(pathname: string) {
	return String(pathname || '')
		.replace(/^\/property\//, '')
		.replace(/\/detail_[^/]+\/?$/, '');
}

/** Listing status in the path: for sale `''`, sold `/sold`, rental `/rentals`. Keys match `propertyStatus[]`. */
export const STATUS_PATH: Record<string, string> = { sold: '/sold', rental: '/rentals' };

/** `ca/sf/sold/@1,2` → `{ geoPath: 'ca/sf/@1,2', status: 'sold' }`. */
export function splitStatusFromGeoPath(geoPath: string) {
	const segments = String(geoPath || '')
		.replace(/^\/+|\/+$/g, '')
		.split('/');
	const index = segments.findIndex(
		(segment, i) => i > 0 && (segment === 'sold' || segment === 'rentals'),
	);
	if (index < 0) {
		return { geoPath: segments.join('/'), status: '' };
	}
	const status = segments[index] === 'sold' ? 'sold' : 'rental';
	segments.splice(index, 1);
	return { geoPath: segments.join('/'), status };
}

/** Search canonical: `/property/<geoPath>` + status suffix, no query. */
export function searchCanonicalPath(geoPath: string, status = '') {
	const trimmed = String(geoPath || '').replace(/^\/+|\/+$/g, '');
	return `/property${trimmed ? `/${trimmed}` : ''}${STATUS_PATH[status] || ''}`;
}

/**
 * Redirect target for old URLs (301), or the url itself.
 * A listing is always `/property/detail_<propertyId>`: geo-prefixed, `/property/detail/...` and `?id=` forms move there.
 * Search status moves from `?propertyStatus[]=` into the path (`/sold`, `/rentals`).
 */
export function canonicalPropertyUrl(url: string) {
	const [path, search = ''] = String(url || '').split('?');
	const params = new URLSearchParams(search);
	const legacy = path.match(/^\/property\/detail\/(?:[a-z]{2}\/[^/]+\/)?([^/]+)\/?$/i);
	const listingId = legacy ? legacy[1] : listingIdFromPath(path);
	const queryId = /^\/property(\/|$)/i.test(path) ? params.get('id') : null;
	const id = listingId || queryId;
	if (id && /^\/property(\/|$)/i.test(path)) {
		const target = propertyListingHref(id);
		return target === path ? url : target;
	}
	const status = params.get('propertyStatus[]') || params.get('propertyStatus') || '';
	if (STATUS_PATH[status] && /^\/property\/[a-z]{2}(\/|$)/i.test(path)) {
		params.delete('propertyStatus[]');
		params.delete('propertyStatus');
		const { geoPath } = splitStatusFromGeoPath(path.replace(/^\/property\//, ''));
		const coords = geoPath.match(/\/(@[^/]+)$/);
		const base = searchCanonicalPath(geoPath.replace(/\/@[^/]+$/, ''), status);
		const rest = params.toString();
		return `${base}${coords ? `/${coords[1]}` : ''}${rest ? `?${rest}` : ''}`;
	}
	// Old geo paths with `.` `'` `(` `)` or accents (`/property/mo/st.-louis`) → clean path.
	const geoMatch = path.match(/^\/property\/([a-z]{2}(?:\/.*)?)$/i);
	if (geoMatch) {
		const clean = `/property/${cleanGeoPath(geoMatch[1])}`;
		if (clean !== path) return `${clean}${search ? `?${search}` : ''}`;
	}
	return url;
}

/** A listing: `/property/detail_<propertyId>`, whatever search it was opened from. */
export function propertyListingHref(propertyId: string) {
	return `/property/detail_${encodeURIComponent(propertyId)}`;
}
