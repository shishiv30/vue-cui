/** Geo boundary upstream (contract: docs/api/geo-boundary.md). */
import { isBoundaryRings } from '../../../helpers/geo.js';
import config from '../config.js';

/** Encoded polylines (one per ring) for a key. Null on miss or error. */
export function searchUpstreamBoundaryByKey(key: string): Promise<string[] | null> {
	// Public host: plain fetch, never the SOA key header.
	return fetch(`${config.geoBoundaryDomain}/${encodeURIComponent(key)}`, {
		signal: AbortSignal.timeout(config.soaTimeout),
	})
		.then((res) => (res.ok ? res.json() : null))
		.then((raw) => (isBoundaryRings(raw) ? raw : null))
		.catch(() => null);
}
