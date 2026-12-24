/**
 * URL helpers: attach hosts to path-only values (no path-format conversion).
 * Use appHost/cdnHost + stored path to build href/src for components.
 * For converting between path formats (e.g. geo slug vs SOA), use helpers/path.js.
 *
 * Definitions (DB + data files use path; render time builds href/src):
 * - path: path-only, no domain, always starts with "/" (e.g. /welcome/point0.jpeg, /property/ny/new-york).
 *         Stored in DB and data/; used for images and links.
 * - href: full URL with domain for <a> links (e.g. https://example.com/property/ny). Built at render
 *         from appHost + path. Use getHref(item) to resolve.
 * - src:  full URL with domain for <img> (e.g. https://cdn.example.com/images/welcome/point0.jpeg).
 *         Built at render via getImgCdnUrl(cdnHost, path). Use getSrc(img) to resolve.
 *
 * CDN images are copied to dist/images/ preserving folder structure from client/assets/images.
 * webpack.config.base.js: images/[path relative to assets/images][name][ext]
 * So e.g. client/assets/images/welcome/point0.jpeg → dist/images/welcome/point0.jpeg
 * Usage: ${cdnHost}/images/welcome/point0.jpeg
 */

/**
 * Build CDN host URL for an image from its path relative to client/assets/images.
 * @param {string} cdnHost - Base host (e.g. config.cdnHost)
 * @param {string} imagePath - Path starting with "/" (e.g. '/welcome/point0.jpeg'); leading slash is stripped when building URL
 * @returns {string} Full URL, e.g. `${cdnHost}/images/welcome/point0.jpeg`
 */
export function getImgCdnUrl(cdnHost: any, imagePath: any) {
	const base = cdnHost ? `${cdnHost}/images` : '/images';
	if (!imagePath.startsWith('/')) {
		imagePath = `/${imagePath}`;
	}
	return imagePath ? `${base}${imagePath}` : '';
}

/** Known welcome images: basename → path starting with "/" (used by callers of getImgCdnUrl) */
export const WELCOME_IMG = {
	point0: '/welcome/point0.jpeg',
	point1: '/welcome/point1.jpeg',
	point2: '/welcome/point2.jpeg',
	point3: '/welcome/point3.jpeg',
};

/**
 * Build href for <a> from link/item.
 * Uses href if present, else appHost + path.
 * If item.id exists, append /detail_<id> before any query string.
 * @param {object} item - { href?, path?, id? }
 * @param {string} appHost - Base app host (no trailing slash)
 * @returns {string}
 */
export function getHref(item: any, appHost = '') {
	if (item == null) return '';
	let url = '';
	if (item.href) {
		url = item.href;
	} else if (item.path) {
		url = `${appHost}${item.path}`;
	}
	if (!url) return '';
	if (!item.id) return url;
	const queryAt = url.indexOf('?');
	const path = queryAt === -1 ? url : url.slice(0, queryAt);
	const query = queryAt === -1 ? '' : url.slice(queryAt);
	if (/\/detail_[^/]+\/?$/.test(path)) return url;
	return `${path.replace(/\/$/, '')}/detail_${encodeURIComponent(item.id)}${query}`;
}

/**
 * Build src for <img> from image object or pre-built URL string.
 * Uses src if present, else getImgCdnUrl(cdnHost, path).
 * @param {object|string} img - { src?, path? } or full URL string
 * @param {string} cdnHost - Base CDN host (no trailing slash)
 * @returns {string}
 */
export function getSrc(img: any, cdnHost = '') {
	if (img == null) return '';
	if (typeof img === 'string') return img;
	if (img.src) return img.src;
	if (img.path) return getImgCdnUrl(cdnHost, img.path);
	return '';
}

export type MapPoint = { lat: number; lng: number };
export type MapCoords = { ne: MapPoint; sw: MapPoint; zoom: number };

function parseMapPoint(value: unknown): MapPoint | null {
	const text = String(Array.isArray(value) ? value[0] : (value ?? ''));
	const match = text.match(/^(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)$/);
	if (!match) return null;
	const lat = Number(match[1]);
	const lng = Number(match[2]);
	return Math.abs(lat) <= 90 && Math.abs(lng) <= 180 ? { lat, lng } : null;
}

/**
 * Map viewport from the URL query: `ne=lat,lng&sw=lat,lng&zoom=N`. Invalid or missing → null.
 * Coordinates live in the query only, never in the path.
 */
export function parseMapCoords(query: Record<string, any> = {}): MapCoords | null {
	const ne = parseMapPoint(query?.ne);
	const sw = parseMapPoint(query?.sw);
	const raw = Array.isArray(query?.zoom) ? query.zoom[0] : query?.zoom;
	const zoom = Number(raw);
	if (!ne || !sw || raw === undefined || raw === '' || !Number.isFinite(zoom)) return null;
	if (ne.lat <= sw.lat || zoom < 0 || zoom > 22) return null;
	return { ne, sw, zoom };
}

/** Query params for a map viewport, 4 decimals: `{ ne: 'lat,lng', sw: 'lat,lng', zoom: 'N' }`. */
export function mapCoordsQuery(
	bounds: { ne: MapPoint; sw: MapPoint },
	zoom: number,
): Record<string, string> {
	const point = (p: MapPoint) => `${p.lat.toFixed(4)},${p.lng.toFixed(4)}`;
	return { ne: point(bounds.ne), sw: point(bounds.sw), zoom: String(Math.round(zoom)) };
}

/** A path of this site: one leading slash, no backslash or control character. */
const isLocalPath = (path: string) =>
	// eslint-disable-next-line no-control-regex
	/^\/(?!\/)/.test(path) && !/[\u0000-\u001F\u007F\\]/.test(path);

function decode(text: string) {
	try {
		return decodeURIComponent(text);
	} catch {
		return null;
	}
}

/**
 * Where a `returnUrl` may lead: a relative path, or a url of `appHost` reduced to its path.
 * Also checked as decoded. Anything else → null.
 */
export function getReturnPathByUrl(url: unknown, appHost: string): string | null {
	if (typeof url !== 'string' || url.length > 2000) return null;
	try {
		const host = new URL(appHost);
		let path = url;
		if (/^https?:\/\//i.test(url)) {
			const absolute = new URL(url);
			if (absolute.origin !== host.origin) return null;
			path = absolute.pathname + absolute.search + absolute.hash;
		}
		let text: string | null = path;
		for (let round = 0; round < 3; round++) {
			// Dot segments can leave a `//` path, so the resolved path is checked too.
			if (!isLocalPath(text) || new URL(text, host).pathname.startsWith('//')) return null;
			const next: string | null = decode(text);
			if (next === null) return null;
			if (next === text) return path;
			text = next;
		}
	} catch {
		// not a url
	}
	return null;
}
