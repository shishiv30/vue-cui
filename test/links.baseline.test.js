/**
 * Baseline of today's search links (LNK-01): what every link builder writes and every reader reads,
 * before the move to one builder. Expected values live in test/fixtures/links.json.
 * Rewrite them only on purpose: `UPDATE_LINKS=1 npx tsx --test test/links.baseline.test.js`,
 * then read the diff.
 */
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import {
	getFilterByDropdown,
	getFilterByQuery,
	getQueryByFilter,
	getQueryStringByFilter,
} from '../helpers/filter.ts';
import {
	canonicalPropertyUrl,
	geoPathFromPath,
	getCanonicalPropertyGeoRedirectPath,
	listingSearchFromPath,
	propertyListingHref,
	searchCanonicalPath,
	splitStatusFromGeoPath,
} from '../helpers/routes/propertySpaRoutes.ts';
import { getHref, mapCoordsQuery, parseMapCoords } from '../helpers/url.ts';
import { buildFilterLinks } from '../helpers/geoCanvas/filterLinks.ts';
import { poiHref } from '../helpers/poiSearch.ts';
import { schoolHref } from '../helpers/schoolSearch.ts';
import { mapPropertyToArticle, mapSchoolToArticle } from '../helpers/article.ts';
import { mapMarket } from '../helpers/market.ts';
import {
	getCitiesForSitemap,
	getCountiesForSitemap,
	getNearbyCityLinks,
	getPathByGeo,
	getPropertyBreadcrumb,
	getStatesForSitemap,
	getZipcodesForSitemap,
} from '../helpers/geo.ts';
import { loadPropertySearchPageState } from '../server/utils/propertyPageState.ts';
import property from '../server/controllers/property.ts';
import { sitemapBreadcrumb } from '../server/page/sitemapUi.ts';
import { fromSoaFilter, toSoaFilter } from '../server/soa/listing/map.ts';
import { toMarket } from '../server/soa/market/map.ts';

const FIXTURE = new URL('./fixtures/links.json', import.meta.url);
const UPDATE = process.env.UPDATE_LINKS === '1';

const cases = [];
const add = (name, run, input) => cases.push({ name, run, input });
const addAll = (group, run, rows) => {
	for (const [name, input] of Object.entries(rows)) add(`${group}: ${name}`, run, input);
};

/** URL query → filter fields → the query string written back. */
const readQuery = (query) => {
	const filter = getFilterByQuery(query);
	// the fixture records the upstream words
	return { filter: toSoaFilter(filter), link: getQueryStringByFilter(filter) };
};
const writeFilter = (filter) => ({
	query: getQueryByFilter(fromSoaFilter(filter)),
	link: getQueryStringByFilter(fromSoaFilter(filter)),
});

const RANGE_KEYS = ['price', 'bed', 'bath', 'sqft', 'lot', 'year', 'hoa'];
addAll(
	'filter range',
	readQuery,
	Object.fromEntries(
		RANGE_KEYS.flatMap((key) => [
			[`${key} min`, { [key]: '2_' }],
			[`${key} max`, { [key]: '_5' }],
			[`${key} both`, { [key]: '2_5' }],
			[`${key} exact`, { [key]: '3_3' }],
		]),
	),
);
addAll(
	'filter type',
	readQuery,
	Object.fromEntries(
		['single_family', 'condo', 'townhouse', 'multi_family', 'mobile', 'land', 'other'].map(
			(type) => [type, { 'propertyType[]': [type] }],
		),
	),
);
addAll('filter type', readQuery, {
	many: { 'propertyType[]': ['single_family', 'condo', 'land'] },
	'no brackets': { propertyType: 'condo' },
	'upper case and spaces': { 'propertyType[]': [' Condo ', 'LAND'] },
	'townhouse and condo': { 'propertyType[]': ['townhouse', 'condo'] },
	'one bad of two': { 'propertyType[]': ['castle', 'land'] },
});
addAll('filter status', readQuery, {
	sold: { 'propertyStatus[]': 'sold' },
	rental: { 'propertyStatus[]': 'rental' },
	'no brackets': { propertyStatus: 'sold' },
	'two values': { 'propertyStatus[]': ['rental', 'sold'] },
	'path word rentals': { 'propertyStatus[]': 'rentals' },
	'sold drops off-market flags': {
		'propertyStatus[]': 'sold',
		construction: 'true',
		openhouse: 'true',
		photo: 'true',
	},
	'rental drops off-market flags': {
		'propertyStatus[]': 'rental',
		construction: 'true',
		openhouse: 'true',
	},
});
addAll('filter flag', readQuery, {
	photo: { photo: 'true' },
	construction: { construction: 'true' },
	openhouse: { openhouse: 'true' },
	'upper case': { photo: 'TRUE' },
	false: { photo: 'false' },
});
addAll(
	'filter sort',
	readQuery,
	Object.fromEntries(
		['price', 'ppsf', 'sqft', 'new', 'lot', 'beds', 'baths', 'updated'].flatMap((sort) =>
			['asc', 'desc'].map((order) => [`${sort} ${order}`, { sort, order }]),
		),
	),
);
addAll('filter sort', readQuery, {
	'no order': { sort: 'price' },
	'bad order': { sort: 'price', order: 'up' },
	'bad sort': { sort: 'year', order: 'asc' },
	'order only': { order: 'asc' },
});
addAll('filter number', readQuery, {
	size: { size: '20' },
	index: { index: '2' },
	'zero index': { index: '0' },
	'negative and decimal': { size: '-1', index: '1.5' },
	'bad numbers': { size: 'all', index: '' },
});
addAll('filter bad', readQuery, {
	empty: {},
	'unknown key': { color: 'red', bed: '2_' },
	'range without underscore': { bed: '2' },
	'range with three parts': { price: '1_2_3' },
	'range with letters': { price: '100k_' },
	'range empty sides': { price: '_' },
	'range min above max': { price: '900_100' },
	'range repeated': { bed: ['2_', '3_'] },
	'range with spaces': { bed: ' _3' },
});
addAll('filter combined', readQuery, {
	everything: {
		price: '250000_1000000',
		bed: '2_4',
		bath: '1_',
		sqft: '1000_2500',
		lot: '_21780',
		year: '1990_',
		hoa: '_500',
		'propertyType[]': ['condo', 'land'],
		photo: 'true',
		construction: 'true',
		openhouse: 'true',
		sort: 'price',
		order: 'asc',
		size: '20',
		index: '2',
	},
	'with map box': { bed: '2_', ne: '30.3,-97.6', sw: '30.2,-97.8', zoom: '13' },
});

addAll('filter write', writeFilter, {
	empty: {},
	'default sort order': { sortColumn: 'listPrice' },
	'unknown sort column': { sortColumn: 'yearBuilt', sortOrder: 'asc' },
	'null and empty bounds': { minPrice: null, maxPrice: '', minBed: 0 },
	'url type values': { propertyTypes: ['townhouse', 'single_family', 'castle'] },
	'unknown status': { searchPropertyStatus: 'ACTIVE' },
	'url status word': { searchPropertyStatus: 'sold' },
	'sold with off-market flags': {
		searchPropertyStatus: 'INACTIVE',
		isNewConstruction: true,
		isOpenHousesOnly: true,
		hasPhoto: true,
	},
	'map bounds are not written': { maxLat: 30.3, maxLng: -97.6, minLat: 30.2, minLng: -97.8 },
});

const readDropdown = (value) => toSoaFilter(getFilterByDropdown(value));
addAll('filter dropdown', readDropdown, {
	empty: { price: ['', ''], propertyType: [], propertyStatus: '', tags: [] },
	ranges: { price: ['100000', ''], bed: ['', '3'], year: ['1990', '2000'] },
	'types, status and tags': {
		propertyType: ['condo', 'land'],
		propertyStatus: 'rental',
		tags: ['photo', 'openhouse', 'pool'],
	},
	'sort is not read': { sort: 'price' },
});

// status in the path
addAll('status canonical', ([geoPath, status]) => searchCanonicalPath(geoPath, status), {
	'geo for sale': ['tx/austin', ''],
	'geo sold': ['tx/austin', 'sold'],
	'geo rental': ['/tx/78701/', 'rental'],
	'search sold': ['search', 'sold'],
	'search rental': ['search', 'rental'],
	'no geo': ['', ''],
	'no geo sold': ['', 'sold'],
	'unknown status': ['tx/austin', 'pending'],
});
addAll('status split', splitStatusFromGeoPath, {
	none: 'tx/austin',
	sold: 'tx/austin/sold',
	rentals: '/tx/78701/rentals/',
	search: 'search/sold',
	'bare sold': 'sold',
	'word rental': 'tx/austin/rental',
});

const REDIRECTS = {
	'sold array': '/property/tx/austin?propertyStatus[]=sold',
	'sold encoded': '/property/tx/austin?propertyStatus%5B%5D=sold&bed=3_',
	'rental plain': '/property/tx/austin?propertyStatus=rental',
	'status word rentals': '/property/tx/austin?propertyStatus[]=rentals',
	'path status replaced': '/property/tx/austin/rentals?propertyStatus[]=sold',
	'status with box':
		'/property/tx/austin?ne=30.3,-97.6&sw=30.2,-97.8&zoom=13&propertyStatus[]=sold',
	'search with status': '/property/search?propertyStatus[]=sold&zoom=13',
	'bare property with status': '/property?propertyStatus[]=sold',
	'sold in path stays': '/property/tx/austin/sold?bed=2_',
	'old geo characters': '/property/mo/st.-louis?bed=2_',
	'old geo and status': '/property/mo/st.-louis?propertyStatus[]=sold',
	'city-state form': '/property/austin-tx',
	'listing under geo': '/property/tx/austin/detail_X',
	'listing under geo with tail and query': '/property/tx/austin/detail_X/sold?bed=2_',
	'listing under geo status': '/property/tx/austin/sold/detail_X',
	'old detail form': '/property/detail/tx/austin/X?bed=2_',
	'old detail short': '/property/detail/X',
	'id query': '/property/tx/austin?id=X&bed=2_',
	'id query on search': '/property/search?id=X',
	'listing stays': '/property/detail_X/search/sold?zoom=13',
	'listing trailing slash': '/property/detail_X/',
	'listing status query stays': '/property/detail_X?propertyStatus[]=sold',
	'not property': '/geo?id=X',
};
addAll('redirect', canonicalPropertyUrl, REDIRECTS);
addAll('redirect geo form', getCanonicalPropertyGeoRedirectPath, {
	'city/state': 'austin/tx',
	'county-state': 'san-mateo-county-ca',
	'city-state/hood': 'san-mateo-ca/pacific-heights',
	'detail prefix': 'detail/tx/austin',
});

// map box
addAll(
	'box write',
	([ne, sw, zoom]) => new URLSearchParams(mapCoordsQuery({ ne, sw }, zoom)).toString(),
	{
		rounding: [{ lat: 30.123456, lng: -97.000049 }, { lat: 30, lng: -97.99995 }, 12.5],
		'short decimals': [{ lat: 30.3, lng: -97.6 }, { lat: 30.2, lng: -97.8 }, 13],
	},
);
addAll('box read', parseMapCoords, {
	full: { ne: '30.3,-97.6', sw: '30.2,-97.8', zoom: '13' },
	'no zoom': { ne: '30.3,-97.6', sw: '30.2,-97.8' },
	'no sw': { ne: '30.3,-97.6', zoom: '13' },
	'ne below sw': { ne: '30.1,-97.6', sw: '30.2,-97.8', zoom: '13' },
	'out of range': { ne: '91,-97.6', sw: '30.2,-97.8', zoom: '13' },
	'zoom too high': { ne: '30.3,-97.6', sw: '30.2,-97.8', zoom: '23' },
	'bad point': { ne: '30.3 -97.6', sw: '30.2,-97.8', zoom: '13' },
});

// geo canvas
const chip = (id, filter, type = 'filter') => ({
	id,
	label: id,
	start: 0,
	dimension: { type, filter },
});
const AUSTIN = { name: 'Austin', state: 'TX', path: 'tx/austin', type: 'city' };
// the recorded chips name filters in upstream words
const ours = (c) => ({
	...c,
	dimension: {
		...c.dimension,
		filter: c.dimension.filter && fromSoaFilter(c.dimension.filter),
	},
});
const canvas = ({ geo, chips, profile }) =>
	buildFilterLinks({ chips: chips.map(ours) }, geo, profile).map(({ id, href }) => ({ id, href }));
const BEDS = chip('beds', { minBed: 3 });
addAll(
	'canvas place',
	canvas,
	Object.fromEntries(
		[
			['state', { name: 'Texas', state: 'TX', path: 'tx', type: 'state' }],
			['county', { name: 'Travis', state: 'TX', path: 'tx/travis_county', type: 'county' }],
			['city', AUSTIN],
			['zip', { name: '78701', state: 'TX', path: 'tx/78701', type: 'zipcode' }],
			[
				'neighborhood',
				{
					name: 'Zilker',
					state: 'TX',
					path: 'tx/austin/zilker_neighborhood',
					type: 'neighborhood',
				},
			],
		].map(([name, geo]) => [name, { geo, chips: [BEDS] }]),
	),
);
addAll('canvas filters', canvas, {
	'no place': { geo: null, chips: [BEDS] },
	'place only': { geo: AUSTIN, chips: [] },
	combined: { geo: AUSTIN, chips: [BEDS, chip('price', { maxPrice: 500000 })] },
	sold: { geo: AUSTIN, chips: [chip('sold', { searchPropertyStatus: 'INACTIVE' })] },
	rental: { geo: AUSTIN, chips: [chip('rent', { searchPropertyStatus: 'FOR_RENT' })] },
	'type and sort': {
		geo: AUSTIN,
		chips: [chip('type', { propertyTypes: ['townhouse'], sortColumn: 'listPrice' })],
	},
	'conflicting bounds keep max': {
		geo: AUSTIN,
		chips: [chip('under', { maxPrice: 500000 }), chip('over', { minPrice: 600000 })],
	},
	'intent below median': {
		geo: AUSTIN,
		chips: [
			{ ...chip('cheap', {}, 'intent'), dimension: { type: 'intent', derive: 'belowMedian' } },
		],
		profile: { realEstateMarket: { medianHomeValue: 555000 } },
	},
});

// POI and school
const PIN = { id: 'poi-1', lat: 30.2672, lng: -97.7431 };
addAll('poi', ([pin, miles, query]) => poiHref(pin, miles, query), {
	'3 miles': [PIN, 3, ''],
	'1 mile with filters': [PIN, 1, 'bed=3_&propertyStatus%5B%5D=rental'],
	'no id, string coords, small radius': [{ lat: '30.2672', lng: '-97.7431' }, 0.1, ''],
	'wide radius': [PIN, 40, ''],
});
const SCHOOL = { id: '11', name: 'Elsa', city: 'Austin', state: 'TX' };
addAll('school', schoolHref, {
	'by id': SCHOOL,
	'city suffix': { ...SCHOOL, city: 'Oklahoma City', state: 'OK' },
	'non-numeric id, city fallback': { ...SCHOOL, id: 'x1', city: 'St. Louis', state: 'MO' },
	'fallback city suffix': { ...SCHOOL, id: 'x1', city: 'Oklahoma City', state: 'OK' },
	'no city': { ...SCHOOL, city: '' },
});
addAll('school card', ([school, filter]) => mapSchoolToArticle(school, filter).href ?? null, {
	'no filter': [SCHOOL, ''],
	filter: [SCHOOL, 'propertyStatus%5B%5D=rental'],
	'no state': [{ ...SCHOOL, state: '' }, 'bed=2_'],
});

// market, nearby, sitemap, breadcrumb
const STATS = [{ monthYear: '2026/11', allTypeMedianListPrice: 400000 }];
const PLACE = {
	state: 'TX',
	county: 'Travis County',
	city: 'Austin',
	zipcode: '78704',
	neighborhood: 'Zilker',
};
addAll(
	'market price links',
	([list, geo]) =>
		mapMarket(toMarket({ [list]: STATS }), geo, '/property/tx/austin').priceLinks.map(
			(link) => link.href,
		),
	{
		city: ['dailyCityStatisticsList', PLACE],
		zip: ['dailyZipcodeStatisticsList', PLACE],
		county: ['dailyCountyStatisticsList', PLACE],
		neighborhood: ['dailyNeighborhoodStatisticsList', PLACE],
		'no state uses page path': ['dailyCityStatisticsList', { city: 'Austin' }],
	},
);

const hrefs = (links) =>
	links.map(({ href, extra }) => (extra ? { href, extra: extra.href } : href));
const CITIES = [
	{ city: 'Austin', state: 'TX', county: 'Travis', path: 'tx/austin', lat: 30.27, lng: -97.74 },
	{
		city: 'St. Edwards',
		state: 'TX',
		county: 'Travis',
		path: 'tx/st-edwards',
		lat: 30.3,
		lng: -97.7,
	},
];
const COUNTIES = [{ state: 'TX', county: 'Travis County', countyCode: 'Travis' }];
const ZIPS = [{ state: 'TX', city: 'Austin', zipcode: '78701' }];
add('nearby: search', () => hrefs(getNearbyCityLinks(CITIES[0], CITIES, '/property')), null);
add('nearby: trends', () => hrefs(getNearbyCityLinks(CITIES[0], CITIES, '/property/trends')), null);
add('sitemap: states, first two', () => hrefs(getStatesForSitemap('/property').slice(0, 2)), null);
add(
	'sitemap: counties',
	() => hrefs(getCountiesForSitemap('tx', '/property/sitemap', COUNTIES, CITIES)),
	null,
);
add(
	'sitemap: cities',
	() => hrefs(getCitiesForSitemap('Travis', 'tx', '/property/sitemap', CITIES, ZIPS)),
	null,
);
add('sitemap: zips', () => hrefs(getZipcodesForSitemap('Austin', 'tx', '/property', ZIPS)), null);
addAll(
	'geo path',
	(geo) => getPathByGeo(geo),
	Object.fromEntries(
		['state', 'county', 'city', 'zipcode', 'neighborhood', 'school', 'address'].map((type) => [
			type,
			{ ...PLACE, type, schoolId: '11', address: '101 Mel St' },
		]),
	),
);
const crumbs = (result) => result.links.map((link) => link.href ?? null);
addAll('breadcrumb', ([geo, text]) => crumbs(getPropertyBreadcrumb(geo, {}, text)), {
	'county page': [{ type: 'county', state: 'tx', county: 'travis' }],
	'not in local data': [{ type: 'city', state: 'tx', city: 'austin' }],
	listing: [{ type: 'address', state: 'tx', city: 'Austin' }, '101 Mel St'],
});
add(
	'breadcrumb: sitemap city',
	() => crumbs(sitemapBreadcrumb({ ...PLACE, neighborhood: '', zipcode: '' })),
	null,
);

// listing links
addAll('listing write', ([id, search]) => propertyListingHref(id, search), {
	bare: ['X'],
	sold: ['X', { status: 'sold' }],
	rental: ['X', { status: 'rental' }],
	search: ['X', { roam: true }],
	'search sold': ['X', { roam: true, status: 'sold' }],
	'search rental': ['X', { roam: true, status: 'rental' }],
	'encoded id': ['a b/c', {}],
});
addAll(
	'listing read',
	(path) => ({ listing: listingSearchFromPath(path), geoPath: geoPathFromPath(path) }),
	{
		bare: '/property/detail_X',
		'search rentals': '/property/detail_X/search/rentals',
		'under geo': '/property/ca/sf/detail_X/sold',
		'encoded id': '/property/detail_a%20b',
		'unknown tail': '/property/detail_X/photos',
		'not a listing': '/property/tx/austin',
	},
);
addAll('listing card', ([item, host]) => getHref(item, host), {
	'from property': [mapPropertyToArticle({ propertyId: 'X' }), ''],
	'with host and query': [{ path: '/property/', id: 'X', href: '' }, 'https://example.com'],
	'keeps query': [{ href: '/property/tx/austin?bed=2_', id: 'X' }, ''],
	'already a listing': [{ path: '/property/detail_X', id: 'Y' }, ''],
});

/** The page request as the server reads it, up to the payload `property.get` receives. */
async function readPage(url) {
	const [path, search = ''] = url.split('?');
	const query = {};
	for (const [key, value] of new URLSearchParams(search)) {
		query[key] = key in query ? [query[key], value].flat() : value;
	}
	const { get } = property;
	let payload;
	property.get = async (value) => {
		payload = value;
		return {};
	};
	try {
		await loadPropertySearchPageState({ path, query, url });
	} finally {
		property.get = get;
	}
	return {
		geo: payload.geo ?? null,
		prId: payload.prId ?? null,
		poiId: payload.poiId,
		status: payload.status,
		listingCity: payload.listingCity,
		filter: toSoaFilter(payload.filter),
	};
}
const BOX = 'ne=30.3000,-97.6000&sw=30.2000,-97.8000&zoom=13';
addAll('page read', readPage, {
	'geo with filters': '/property/tx/austin?bed=3_&price=_500000',
	'geo sold': '/property/tx/78701/sold',
	'geo rentals with box': `/property/tx/austin/rentals?${BOX}`,
	'search with box': `/property/search?${BOX}`,
	'search sold': `/property/search/sold?${BOX}`,
	'search rentals': `/property/search/rentals?${BOX}`,
	'search with poi': `/property/search?${BOX}&poi[]=poi-1`,
	'listing bare': '/property/detail_X',
	'listing sold': '/property/detail_X/sold',
	'listing search rentals': `/property/detail_X/search/rentals?${BOX}&bed=2_`,
	'listing under geo': '/property/tx/austin/detail_X',
	'school by id': '/property/tx/austin/11_school',
});

const actual = [];
for (const { name, run, input } of cases) {
	const expected = await run(structuredClone(input));
	actual.push(JSON.parse(JSON.stringify({ name, input, expected: expected ?? null })));
}

if (UPDATE) {
	writeFileSync(FIXTURE, `${JSON.stringify(actual, null, '\t')}\n`);
	console.log(`UPDATE_LINKS: wrote ${actual.length} rows to test/fixtures/links.json`);
}

describe('search links baseline', () => {
	const stored = existsSync(FIXTURE) ? JSON.parse(readFileSync(FIXTURE, 'utf8')) : null;

	test('fixture has the same rows, each once', () => {
		assert.ok(stored, 'test/fixtures/links.json is missing (UPDATE_LINKS=1 writes it)');
		assert.deepEqual(
			stored.map((row) => row.name),
			actual.map((row) => row.name),
		);
		assert.equal(new Set(actual.map((row) => row.name)).size, actual.length, 'duplicate name');
	});

	const byName = new Map((stored ?? []).map((row) => [row.name, row]));
	for (const row of actual) {
		test(row.name, () => {
			assert.deepEqual(row, byName.get(row.name));
		});
	}
});
