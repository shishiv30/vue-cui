/**
 * Geo boundary by key (contract: docs/api/geo-boundary.md). Fetch function only, no router.
 *
 * Sources, in order:
 * 1. Local files `{GEO_BOUNDARY_DIR}/{key}`, built by scripts/boundaries (Census TIGER + crawled
 *    neighborhoods). The file names are listed once, so a key that is not local costs no disk read.
 * 2. The upstream `{GEO_BOUNDARY_DOMAIN}/{key}`, for anything not on disk.
 */
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { BOUNDARY_KEY_RE, isBoundaryRings } from '../../helpers/geo.js';
import config from '../config.js';
import soaConfig from '../soa/config.js';

const MAX_CACHE = 500;
/** Boundaries never change: cache the request per key (shared by concurrent callers), LRU order. */
const cache = new Map<string, Promise<string[] | null>>();

/** Local key names, listed once. An empty set (missing dir) sends every key upstream. */
let localKeys: Promise<Set<string>> | null = null;
function getLocalKeys(): Promise<Set<string>> {
	localKeys ??= readdir(config.geoBoundaryDir)
		.then((names) => new Set(names))
		.catch((err) => {
			console.warn(`[geo-boundary] no local files in ${config.geoBoundaryDir}: ${err.code}`);
			return new Set<string>();
		});
	return localKeys;
}

async function readLocal(key: string): Promise<string[] | null> {
	if (!(await getLocalKeys()).has(key)) {
		return null;
	}
	try {
		const raw = JSON.parse(await readFile(path.join(config.geoBoundaryDir, key), 'utf8'));
		return isBoundaryRings(raw) ? raw : null;
	} catch {
		return null;
	}
}

function fetchUpstream(key: string): Promise<string[] | null> {
	// Public host: plain fetch, never the SOA key header.
	return fetch(`${soaConfig.geoBoundaryDomain}/${encodeURIComponent(key)}`, {
		signal: AbortSignal.timeout(soaConfig.soaTimeout),
	})
		.then((res) => (res.ok ? res.json() : null))
		.then((raw) => (isBoundaryRings(raw) ? raw : null))
		.catch(() => null);
}

async function fetchBoundary(key: string): Promise<string[] | null> {
	return (await readLocal(key)) || fetchUpstream(key);
}

/** Encoded polylines (one per ring) for a key from `getBoundaryKey`. Null on bad key, miss or error. */
export async function getGeoBoundary(key: string | null): Promise<string[] | null> {
	if (!key || !BOUNDARY_KEY_RE.test(key)) {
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
