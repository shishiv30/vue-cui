/**
 * Geo boundary by key (contract: docs/api/geo-boundary.md): local files first, then the SOA.
 *
 * Sources, in order:
 * 1. Local files `{GEO_BOUNDARY_DIR}/{key}`, built by scripts/boundaries (Census TIGER + crawled
 *    neighborhoods). The file names are listed once, so a key that is not local costs no disk read.
 * 2. The state shapes in the repo (searchBoundaryFile.ts), so every state answers without files.
 * 3. The upstream (server/soa/boundary/api.ts), for anything not on disk.
 */
import { readdir } from 'node:fs/promises';
import { BOUNDARY_KEY_RE } from '../../helpers/geo.js';
import config from '../config.js';
import { soa } from '../soa/index.js';
import { searchBundledBoundaryByKey, searchFileBoundaryByKey } from './searchBoundaryFile.js';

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

async function searchLocalBoundaryByKey(key: string): Promise<string[] | null> {
	return (await getLocalKeys()).has(key)
		? searchFileBoundaryByKey(config.geoBoundaryDir, key)
		: searchBundledBoundaryByKey(key);
}

async function searchUncachedBoundaryByKey(key: string): Promise<string[] | null> {
	return (await searchLocalBoundaryByKey(key)) || soa.boundary.searchUpstreamBoundaryByKey(key);
}

/** Encoded polylines (one per ring) for a key from `getBoundaryKey`. Null on bad key, miss or error. */
export async function searchBoundaryByKey(key: string | null): Promise<string[] | null> {
	if (!key || !BOUNDARY_KEY_RE.test(key)) {
		return null;
	}
	let req = cache.get(key);
	if (req) {
		cache.delete(key); // re-insert: most recent last
	} else {
		req = searchUncachedBoundaryByKey(key);
		// failures are not kept, so the next request retries
		req.then((raw) => raw || cache.delete(key));
		if (cache.size >= MAX_CACHE) {
			cache.delete(cache.keys().next().value as string);
		}
	}
	cache.set(key, req);
	return req;
}
