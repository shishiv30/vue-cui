import { PROPERTY_FIELDS } from '../filter';
import { cleanGeoPath, isValidStateCode } from '../geo.js';
import { buildLink } from '../searchLink';
/**
 * Shared property SPA URL patterns for server routes and client Router.
 * Sitemap, detail, and geo HTML are Vue SSR. These patterns classify those URLs.
 */

export const PROPERTY_SEG = {
	STATE: '[a-z]{2}',
	ZIP_OR_SLUG: '[0-9a-z-]+',
	GUID: '[0-9a-z-]+',
	GEO_SLUG: '[^/]+',
	/** Tail after /property for geo catch-all (slugs, underscores). */
	GEO_TAIL: '[/0-9a-zA-Z_.,\\-]+',
};

const { STATE, GEO_TAIL } = PROPERTY_SEG;

/** Trends place: a city, a zip, or `<city>/<neighborhood>` (same slugs as the geo search). */
const TRENDS_PLACE = '[^/@]+(?:/[^/@]+)?';

/** Search is `/property/<geoPath>[/sold|/rentals]`. A listing is `/property/detail_<propertyId>`. */
export const PROPERTY_SPA_ROUTES = {
	trends: {
		source: `^/property/trends/(${STATE})/(${TRENDS_PLACE})/?$`,
		paramNames: ['state', 'place'],
	},
	geo: {
		source: `^/property(${GEO_TAIL})/?$`,
		paramNames: ['tail'],
	},
};

/** Match order: trends, then geo. Listing id is the `id` query, not a path segment. */
export const PROPERTY_SPA_ROUTE_ORDER = ['trends', 'geo'];

const DEFAULT_FLAGS = 'i';

/**
 * @see docs/routes-reference.md (map: property-spa-routes)
 * @param {'trends' | 'geo'} id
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
 * Which server-side regex would match first (detail and geo only).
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

/** Listing tail: `/detail_<id>[/search][/sold|/rentals]` (the search the list beside it shows). */
const LISTING_TAIL = /\/detail_([^/]+)(\/search)?(\/sold|\/rentals)?\/?$/i;

/** `/property/detail_1/search/sold` → `{ id: '1', roam: true, status: 'sold' }`. No listing → null. */
export function listingSearchFromPath(pathname: string) {
	const match = String(pathname || '').match(LISTING_TAIL);
	if (!match) {
		return null;
	}
	const status = match[3]?.toLowerCase() === '/sold' ? 'sold' : match[3] ? 'rental' : '';
	return { id: decodeURIComponent(match[1]), roam: !!match[2], status };
}

export function listingIdFromPath(pathname: string) {
	return listingSearchFromPath(pathname)?.id ?? '';
}

/** Geo part of a property path: `/property/ca/sf/detail_1` → `ca/sf`. */
export function geoPathFromPath(pathname: string) {
	return String(pathname || '')
		.replace(LISTING_TAIL, '')
		.replace(/^\/property\/?/, '');
}

/** Listing status in the path: for sale `''`, sold `/sold`, rental `/rentals`. Keys match `propertyStatus[]`. */
const STATUS_PATH: Record<string, string> = Object.fromEntries(
	Object.entries(PROPERTY_FIELDS.find((field) => field.inPath)!.inPath!).map(([status, word]) => [
		status,
		`/${word}`,
	]),
);

/** `ca/sf/sold` → `{ geoPath: 'ca/sf', status: 'sold' }`. */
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
	const path = String(geoPath || '').replace(/^\/+|\/+$/g, '');
	// an unknown status is not written
	const filter = Object.hasOwn(STATUS_PATH, status) ? { propertyStatus: status } : {};
	return buildLink({ type: 'property', geo: { path }, filter });
}

/**
 * Old place forms → `/property/<geoPath>`, else null: `austin-tx` and `austin/tx` (city),
 * `san-mateo-county-ca`, `san-mateo-ca/<neighborhood>`, and any of them after `detail/`.
 * A path that starts with a state code is never read as an old form (`az/so-hi` is a real city).
 */
export function getCanonicalPropertyGeoRedirectPath(tail: string) {
	const segments = String(tail || '')
		.split('/')
		.filter(Boolean);
	const trimmed = segments[0] === 'detail';
	if (trimmed) segments.shift();
	const [first = '', second, more] = segments;
	if (!first || more || /^(sitemap|trends|search|detail)$|^detail_/i.test(first)) return null;
	const match = first.match(/^(.+?)(-county)?-([a-z]{2})$/i);
	const named = match && isValidStateCode(match[3]) ? match : null;
	let geoPath = '';
	if (!second) {
		if (named) geoPath = `${named[3]}/${named[1]}${named[2] ? '_county' : ''}`;
	} else if (named && !named[2] && !isValidStateCode(second) && second !== 'detail') {
		const hood = second.replace(/_neighborhood$/i, '').replace(/_/g, '-');
		geoPath = `${named[3]}/${named[1]}/${hood}_neighborhood`;
	} else if (!named && isValidStateCode(second) && !isValidStateCode(first)) {
		geoPath = `${second}/${first}`;
	}
	if (geoPath) return `/property/${geoPath.toLowerCase()}`;
	return trimmed ? `/property/${segments.join('/')}` : null;
}

/**
 * Redirect target for old URLs (301), or the url itself. One hop: the target never redirects again.
 * A listing is always `/property/detail_<propertyId>`: geo-prefixed, `/property/detail/...` and `?id=` forms move there.
 * Search: old place forms and characters are cleaned, and `?propertyStatus[]=` moves into the path
 * (`/sold`, `/rentals`). Bare `/property` is the states list, so its query stays.
 */
export function canonicalPropertyUrl(url: string) {
	const [, path, search = ''] = String(url || '').match(/^([^?]*)(?:\?([\s\S]*))?$/)!;
	if (!/^\/property(\/|$)/i.test(path)) return url;
	const params = new URLSearchParams(search);
	const withQuery = (target: string, query: string) => (query ? `${target}?${query}` : target);
	const legacy = path.match(/^\/property\/detail\/(?:[a-z]{2}\/[^/]+\/)?([^/]+)\/?$/i);
	const listingId = legacy ? legacy[1] : listingIdFromPath(path);
	const queryId = params.get('id');
	const id = listingId || queryId;
	if (id) {
		// keep the search tail (`/search`, `/sold`, also a status before the listing)
		const tail = legacy ? null : listingSearchFromPath(path);
		const status = tail?.status || (tail ? splitStatusFromGeoPath(path).status : '');
		const target = propertyListingHref(id, { roam: tail?.roam, status });
		if (target === path.replace(/\/$/, '')) return url;
		if (queryId) params.delete('id');
		return withQuery(target, queryId ? params.toString() : search);
	}
	const raw = path.slice('/property/'.length).replace(/\/+$/, '');
	const split = splitStatusFromGeoPath(raw);
	const oldForm = getCanonicalPropertyGeoRedirectPath(
		// cleaned first, so `..` and symbol-only segments drop out in this hop
		cleanGeoPath(split.geoPath),
	)?.slice('/property/'.length);
	const isPlace = !!oldForm || /^[a-z]{2}(\/|$)/i.test(split.geoPath);
	// Old geo paths with `.` `'` `(` `)` or accents (`mo/st.-louis`) → clean path.
	const geoPath = isPlace ? cleanGeoPath(oldForm ?? split.geoPath) : split.geoPath;
	const queryStatus = params.get('propertyStatus[]') || params.get('propertyStatus') || '';
	const moveStatus = (isPlace || geoPath === 'search') && Object.hasOwn(STATUS_PATH, queryStatus);
	if (!moveStatus && geoPath === split.geoPath) return url;
	if (moveStatus) {
		params.delete('propertyStatus[]');
		params.delete('propertyStatus');
	}
	return withQuery(
		searchCanonicalPath(geoPath, moveStatus ? queryStatus : split.status),
		moveStatus ? params.toString() : search,
	);
}

/**
 * A listing: `/property/detail_<propertyId>`. With a search, its tail: `/search` (map box only,
 * no boundary) and the status (`/sold`, `/rentals`). Canonical is the bare url.
 */
export function propertyListingHref(
	propertyId: string,
	search: { roam?: boolean; status?: string } = {},
) {
	return `/property/detail_${encodeURIComponent(propertyId)}${search.roam ? '/search' : ''}${STATUS_PATH[search.status || ''] || ''}`;
}

/** `/search` in the path: the map box decides the area. */
export function isRoamPath(pathname: string) {
	return /\/search(\/|$)/.test(pathname);
}

/**
 * The url of a listing opened from `fromPath`. Its own tail wins (refresh, paste), else it takes
 * the search of the list (`/search`, status).
 */
export function listingHrefFrom(toPath: string, fromPath: string) {
	const own = listingSearchFromPath(toPath);
	const search =
		own && (own.roam || own.status)
			? own
			: {
					roam: fromPath.startsWith('/property/') && isRoamPath(fromPath),
					status: splitStatusFromGeoPath(fromPath).status,
				};
	return propertyListingHref(listingIdFromPath(toPath), search);
}

/** The search path with another status; the place (or `search`) stays. */
export function searchPathWithStatus(pathname: string, status: string) {
	const { geoPath } = splitStatusFromGeoPath(geoPathFromPath(pathname));
	// a bare `/property/sold` has no place: the status is the whole path
	return searchCanonicalPath(/^(sold|rentals)$/.test(geoPath) ? '' : geoPath, status);
}

/** The list API call of a search url (`/property/<place>?query`). Not a search page → null. */
export function searchApiUrl(href: string) {
	const [, rawPath, query] = href.match(/^([^?]*)([\s\S]*)$/)!;
	const path = rawPath.replace(/\/+$/, '');
	if (path === '/property' || matchPropertySpaRoute(path)?.id !== 'geo') {
		return null;
	}
	const place = geoPathFromPath(path);
	const { geoPath, status } = splitStatusFromGeoPath(place);
	if (geoPath !== 'search') {
		return `/api/property/search/${place}${query}`;
	}
	// the map box only: the status goes as a query
	const params = new URLSearchParams(query);
	if (status) params.set('propertyStatus[]', status);
	return `/api/property/search?${params}`;
}
