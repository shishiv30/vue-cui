/**
 * Service worker source. `npm run build:vite` bundles it to dist/sw.js (esbuild) and fills
 * `self.__WB_MANIFEST` with the built assets (workbox-build). Registered by client/src/main.ts.
 * Pages are SSR: navigations go to the network first; there is no app-shell fallback.
 */
import { precacheAndRoute } from 'workbox-precaching';
import { registerRoute } from 'workbox-routing';
import { CacheFirst, NetworkFirst, StaleWhileRevalidate } from 'workbox-strategies';
import { CacheableResponsePlugin } from 'workbox-cacheable-response';
import { ExpirationPlugin } from 'workbox-expiration';

const DAY_SECONDS = 24 * 60 * 60;
const okOnly = new CacheableResponsePlugin({ statuses: [200] });
/** A signed-in page is `private, no-store`: keep no copy of it. */
const skipNoStore = {
	cacheWillUpdate: async ({ response }) =>
		response.headers.get('Cache-Control')?.includes('no-store') ? null : response,
};

precacheAndRoute(self.__WB_MANIFEST);

// HTML pages: fresh when online, last copy when offline.
registerRoute(
	({ request }) => request.mode === 'navigate',
	new NetworkFirst({ cacheName: 'pages', plugins: [okOnly, skipNoStore] }),
);

registerRoute(
	({ request }) => ['style', 'script', 'worker'].includes(request.destination),
	new StaleWhileRevalidate({ cacheName: 'resources', plugins: [okOnly] }),
);

registerRoute(
	({ request }) => request.destination === 'image',
	new CacheFirst({
		cacheName: 'images',
		plugins: [okOnly, new ExpirationPlugin({ maxEntries: 50, maxAgeSeconds: 30 * DAY_SECONDS })],
	}),
);

registerRoute(
	({ request }) => request.destination === 'font',
	new CacheFirst({
		cacheName: 'fonts',
		plugins: [
			new CacheableResponsePlugin({ statuses: [0, 200] }),
			new ExpirationPlugin({ maxEntries: 30, maxAgeSeconds: 365 * DAY_SECONDS }),
		],
	}),
);
