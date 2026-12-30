/**
 * Shared by scripts/soa-fixtures.mjs (record) and test/soa.fixtures.test.js (replay).
 *
 * A fixture is `{ now, input, calls: [{ service, method, path, query, body, response }], output }`;
 * a call answered 404 also has `status`.
 * Upstream calls are matched by service + method + path + query + body, never by host.
 *
 * For stable output:
 * - `Date` is frozen at the fixture's `now`: listing durations and the footer year are relative.
 * - `requestId`, `logs` and curls are not part of loader output (BaseController adds them), so
 *   nothing else is dropped.
 */
import { mock } from 'node:test';

export const SERVICES = {
	property: 'propertyApiDomain',
	market: 'marketStatisticsApiDomain',
	boundary: 'geoBoundaryDomain',
};

/** Austin, TX centre: a public point, not a listing's address. */
const POINT = { lat: '30.2672', lng: '-97.7431' };

const page = (loader, path, query = {}) => ({ loader, path, query });

/** `detail*` and `boundary` get their ids from upstream data at record time (stored in `input`). */
export const CASES = {
	'search-city': page('search', '/property/tx/austin'),
	'search-sold': page('search', '/property/tx/austin/sold'),
	'search-map': page('search', '/property/search', {
		ne: '30.2900,-97.7200',
		sw: '30.2400,-97.7700',
		zoom: '13',
	}),
	'search-school': page('search', '/property/tx/austin/4820392_school'),
	'search-rental': page('search', '/property/tx/austin/rentals'),
	'search-open-house': page('search', '/property/tx/austin', { openhouse: 'true' }),
	detail: page('detail', ''),
	'detail-rental': page('detail', ''),
	'detail-open-house': page('detail', ''),
	trends: page('trends', '/property/trends/tx/austin'),
	'section-market': { loader: 'market', query: { path: 'tx/austin' } },
	'section-for-sale': { loader: 'forSale', query: POINT },
	'section-sold': { loader: 'sold', query: POINT },
	boundary: { loader: 'boundary', key: '' },
};

/** Point the app and SOA configs at stub values (each takes its own keys); returns a restore. */
export function stubConfig(configs, values) {
	const restores = configs.map((config) => {
		const before = { ...config };
		for (const key of Object.keys(config)) {
			if (key in values) config[key] = values[key];
		}
		return () => Object.assign(config, before);
	});
	return () => restores.forEach((restore) => restore());
}

export const STUB_CONFIG = {
	propertyApiDomain: 'http://property.test',
	marketStatisticsApiDomain: 'http://market.test',
	geoBoundaryDomain: 'http://boundary.test',
	geoBoundaryDir: '/nonexistent-boundary-dir',
	soaApiKey: '',
	appHost: 'http://app.test',
	cdnHost: 'http://cdn.test',
};

/** The request a fetch call makes, without the host. `domains`: service → configured base URL. */
export function describeCall(url, init, domains) {
	const href = String(url);
	const [service, base] =
		Object.entries(domains).find(([, domain]) => domain && href.startsWith(`${domain}/`)) || [];
	if (!service) return null;
	const parsed = new URL(href.slice(base.length), 'http://host.test');
	return {
		service,
		method: init?.method || 'GET',
		path: parsed.pathname,
		query: Object.fromEntries(parsed.searchParams),
		body: init?.body ? JSON.parse(init.body) : null,
	};
}

const sortKeys = (_, value) =>
	value && typeof value === 'object' && !Array.isArray(value)
		? Object.fromEntries(Object.entries(value).sort(([a], [b]) => (a < b ? -1 : 1)))
		: value;

export function callKey({ service, method, path, query, body }) {
	return JSON.stringify({ service, method, path, query, body }, sortKeys);
}

/** JSON form of the loader result; `uiData.data` fields equal to the page's are not stored twice. */
function normalize(result) {
	const out = JSON.parse(JSON.stringify(result ?? null));
	const data = out?.state?.uiData?.data;
	for (const key of Object.keys(data || {})) {
		if (JSON.stringify(data[key]) === JSON.stringify(out.state[key])) data[key] = '=state';
	}
	return out;
}

/** Run one case's loader with `Date` frozen at `now`. App modules load late: config reads env. */
export async function runCase(input, now) {
	const pages = await import('../../server/utils/propertyPageState.js');
	const sections = await import('../../server/controllers/geoSections.js');
	const { searchBoundaryByKey } = await import('../../server/utils/geoBoundary.js');
	const { runWithSoaLogs } = await import('../../server/utils/requestLog.js');
	const { initialGeoData } = await import('../../data/index.js');
	await initialGeoData();
	const loaders = {
		search: pages.loadPropertySearchPageState,
		detail: pages.loadPropertyPageState,
		trends: pages.loadPropertyTrendsPageState,
	};
	const run = () => {
		const { loader, path, query, key } = input;
		// Signed in: search results need a session.
		const session = { user: { id: 'fixture-user' } };
		if (loaders[loader]) return loaders[loader]({ path, query: { ...query }, session });
		if (loader === 'market') return sections.searchMarketSectionByGeo(query);
		if (loader === 'forSale') return sections.searchHomesSectionByGeo(query, 'sale');
		if (loader === 'sold') return sections.searchHomesSectionByGeo(query, 'sold');
		return searchBoundaryByKey(key);
	};
	mock.timers.enable({ apis: ['Date'], now });
	try {
		return normalize(
			await new Promise((resolve, reject) => {
				runWithSoaLogs(() => run().then(resolve, reject));
			}),
		);
	} finally {
		mock.timers.reset();
	}
}

/** Mute app logs (curls and config lines hold hosts); returns a restore function. */
export function muteConsole() {
	const before = { ...console };
	for (const name of ['log', 'info', 'warn', 'error']) console[name] = () => {};
	return () => Object.assign(console, before);
}
