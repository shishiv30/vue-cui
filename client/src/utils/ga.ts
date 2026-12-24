/**
 * GA4: a second `track` listener beside the collector, and the only file that knows GA
 * (docs/integration/platform/tracking.md). No id: nothing loads and nothing listens.
 * Sent: the keys helpers/trackEvents.ts allows, and page paths without query or hash.
 */
import type { Router } from 'vue-router';
import { on } from './event';
import { cleanEvent } from '../../../helpers/trackEvents';

/** Our event -> GA event. An event not listed here is not sent to GA. */
export const GA_EVENTS: Record<string, string> = {
	workflow_start: 'workflow_start',
	workflow_step: 'workflow_step',
	workflow_back: 'workflow_back',
	workflow_done: 'workflow_done',
	lead_send: 'generate_lead',
	sign_in: 'login',
	sign_up: 'sign_up',
	favorite_add: 'add_to_wishlist',
	favorite_remove: 'favorite_remove',
	search_save: 'search_save',
};

const SRC = 'https://www.googletagmanager.com/gtag/js';

type GaWindow = Window & { dataLayer?: unknown[]; requestIdleCallback?: (cb: () => void) => void };

const stripUrl = (url: string) => url.split(/[?#]/)[0];

/** Do Not Track or Global Privacy Control. */
const optedOut = () =>
	navigator.doNotTrack === '1' ||
	(navigator as Navigator & { globalPrivacyControl?: boolean }).globalPrivacyControl === true;

/** `load` once the page has loaded and is idle. */
function whenIdle(load: () => void) {
	const idle = () => {
		const win = window as GaWindow;
		if (win.requestIdleCallback) win.requestIdleCallback(load);
		else setTimeout(load, 1);
	};
	if (document.readyState === 'complete') idle();
	else window.addEventListener('load', idle, { once: true });
}

let installed = false;

/** Call once, in the client entry. */
export function installGa(id: string, router: Router) {
	if (installed || !id || typeof window === 'undefined' || optedOut()) return;
	installed = true;

	const win = window as GaWindow;
	win.dataLayer ||= [];
	// gtag.js reads `arguments` objects, not arrays. Calls wait here until the script loads.
	function gtag(..._args: unknown[]) {
		// eslint-disable-next-line prefer-rest-params
		win.dataLayer!.push(arguments);
	}
	gtag('js', new Date());

	let lastPath: string | null = null;
	function pageView(path: string) {
		if (path === lastPath) return;
		const referrer = lastPath === null ? stripUrl(document.referrer) : location.origin + lastPath;
		const first = lastPath === null;
		lastPath = path;
		// Set for every later hit too, so GA never reads the full url or the document title
		// (a title can hold an address or search text).
		const page = {
			page_location: location.origin + path,
			page_referrer: referrer,
			page_title: path,
		};
		gtag('set', page);
		if (first) {
			gtag('config', id, {
				...page,
				send_page_view: false,
				allow_google_signals: false,
				allow_ad_personalization_signals: false,
			});
		}
		gtag('event', 'page_view', page);
	}

	router.afterEach((to, _from, failure) => {
		if (!failure) pageView(stripUrl(to.path));
	});
	// Also the first page, when its navigation ended before the hook; `lastPath` drops a repeat.
	router.isReady().then(() => pageView(stripUrl(router.currentRoute.value.path)));

	on('track.ga', (payload) => {
		const event = cleanEvent(payload);
		const name = event && GA_EVENTS[event.event];
		if (name) gtag('event', name, event.data);
	});

	whenIdle(() => {
		const script = document.createElement('script');
		script.async = true;
		script.src = `${SRC}?id=${encodeURIComponent(id)}`;
		document.head.appendChild(script);
	});
}
