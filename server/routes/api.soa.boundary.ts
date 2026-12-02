/**
 * Geo boundary (GEO_BOUNDARY_DOMAIN). Fetch function only, no router. Contract: docs/api/geo-boundary.md.
 */
import config from '../config.js';

const MAX_CACHE = 500;
/** Boundaries never change: cache the request per key (shared by concurrent callers), LRU order. */
const cache = new Map<string, Promise<string[] | null>>();

function fetchBoundary(key: string): Promise<string[] | null> {
	// Public host: plain fetch, never the SOA key header.
	return fetch(`${config.geoBoundaryDomain}/${encodeURIComponent(key)}`, {
		signal: AbortSignal.timeout(config.soaTimeout),
	})
		.then((res) => (res.ok ? res.json() : null))
		.then((raw) =>
			Array.isArray(raw) && raw.length && raw.every((ring) => typeof ring === 'string')
				? raw
				: null,
		)
		.catch(() => null);
}

/** Encoded polylines (one per ring) for a key from `getBoundaryKey`. Null on no key or error. */
export async function getGeoBoundary(key: string | null): Promise<string[] | null> {
	if (!key) {
		return null;
	}
	let req = cache.get(key);
	if (req) {
		cache.delete(key); // re-insert: most recent last
	} else {
		req = fetchBoundary(key);
		// failures are not kept, so the next request retries
		req.then((raw) => raw || cache.delete(key));
		if (cache.size >= MAX_CACHE) {
			cache.delete(cache.keys().next().value as string);
		}
	}
	cache.set(key, req);
	return req;
}
