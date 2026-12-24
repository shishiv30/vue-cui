import { DAY_MS, HOUR_MS, MINUTE_MS, WEEK_MS } from '../../helpers/time.js';

const seconds = (ms: number) => Math.round(ms / 1000);

/** Cache-Control values used by the API routes. */
export const CACHE_CONTROL = {
	NO_STORE: 'no-store',
	/** A page with a signed-in user: no browser, CDN or service worker copy. */
	PRIVATE_PAGE: 'private, no-store',
	/** Cache, but revalidate every time (ETag). */
	REVALIDATE: 'no-cache',
	SHORT: `public, max-age=${seconds(5 * MINUTE_MS)}`,
	PRIVATE_HOUR: `private, max-age=${seconds(HOUR_MS)}`,
	DAY: `public, max-age=${seconds(DAY_MS)}`,
	WEEK: `public, max-age=${seconds(WEEK_MS)}`,
} as const;
