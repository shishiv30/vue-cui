import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildLink, CONTENT_TYPES, filterQueryOf, parseLink } from '../helpers/searchLink.ts';
import { buildFilterLinks } from '../helpers/geoCanvas/filterLinks.ts';
import { poiHref } from '../helpers/poiSearch.ts';
import { mapSchoolToArticle } from '../helpers/article.ts';
import { PROPERTY_FIELDS } from '../helpers/filter.ts';
import { getGeoByPath } from '../helpers/geo.ts';

/** history / creature are examples of the standard, not features. */
const TYPES = [
	...CONTENT_TYPES,
	{ type: 'history', fields: [{ key: 'year', kind: 'range' }] },
	{ type: 'creature', fields: [{ key: 'element', kind: 'many' }] },
];

const geo = (path) => ({ ...getGeoByPath(path), path });
const BOX = { ne: { lat: 30.3, lng: -97.6 }, sw: { lat: 30.2, lng: -97.8 }, zoom: 13 };
const BOX_QUERY = 'ne=30.3000%2C-97.6000&sw=30.2000%2C-97.8000&zoom=13';
const property = (rest) => ({ type: 'property', filter: {}, ...rest });
const roundTrip = (search) => {
	const link = buildLink(search, TYPES);
	assert.deepEqual(parseLink(link, TYPES), search, link);
	return link;
};

describe('standard examples', () => {
	const rows = {
		'/property/tx/austin?price=_500000&bed=3_': property({
			geo: geo('tx/austin'),
			filter: { price: { max: 500000 }, bed: { min: 3 } },
		}),
		'/property/tx/78701/sold': property({
			geo: geo('tx/78701'),
			filter: { propertyStatus: 'sold' },
		}),
		[`/property/search/rentals?${BOX_QUERY}`]: property({
			roam: true,
			box: BOX,
			filter: { propertyStatus: 'rental' },
		}),
		[`/property/search?${BOX_QUERY}&poi%5B%5D=a1`]: property({
			roam: true,
			box: BOX,
			filter: { poi: ['a1'] },
		}),
		'/history/tx/austin?year=1900_1950': {
			type: 'history',
			geo: geo('tx/austin'),
			filter: { year: { min: 1900, max: 1950 } },
		},
		[`/creature/search?${BOX_QUERY}&element%5B%5D=fire`]: {
			type: 'creature',
			roam: true,
			box: BOX,
			filter: { element: ['fire'] },
		},
	};
	for (const [link, search] of Object.entries(rows)) {
		test(link, () => {
			assert.equal(buildLink(search, TYPES), link);
			assert.deepEqual(parseLink(link, TYPES), search);
		});
	}
});

const FILTERS = {
	none: {},
	'range min': { price: { min: 1 } },
	'range max': { hoa: { max: 500 } },
	'range both': { year: { min: 1990, max: 2000 } },
	many: { propertyType: ['condo', 'land'] },
	flags: { photo: true, construction: true, openhouse: true },
	'one and number': { sort: 'price', order: 'asc', size: 20, index: 0 },
	ids: { poi: ['a b', 'c&d=e'] },
};
const GEOS = {
	state: 'tx',
	county: 'tx/travis_county',
	city: 'tx/austin',
	zip: 'tx/78701',
	neighborhood: 'tx/austin/zilker_neighborhood',
	school: 'tx/austin/11_school',
	address: 'tx/austin/101-mel-st_address',
};

describe('round trip', () => {
	for (const [name, filter] of Object.entries(FILTERS)) {
		test(`filter: ${name}`, () => roundTrip(property({ geo: geo('tx/austin'), filter })));
	}
	for (const status of ['sold', 'rental']) {
		test(`status: ${status}`, () => {
			const filter = { propertyStatus: status, bed: { min: 2 } };
			const link = roundTrip(property({ geo: geo('tx/austin'), filter }));
			assert.ok(!link.includes('propertyStatus'));
		});
	}
	for (const [name, path] of Object.entries(GEOS)) {
		test(`geo: ${name}`, () => {
			roundTrip(property({ geo: geo(path) }));
			roundTrip(property({ geo: geo(path), box: BOX, filter: { propertyStatus: 'sold' } }));
			// without `path` it is built from the names
			const named = property({ geo: getGeoByPath(path) });
			assert.equal(buildLink(named), `/property/${path}`);
		});
	}
	test('roam with and without box', () => {
		assert.equal(roundTrip(property({ roam: true })), '/property/search');
		roundTrip(property({ roam: true, box: BOX }));
	});
	test('item with each tail', () => {
		for (const roam of [{}, { roam: true }]) {
			for (const status of [undefined, 'sold', 'rental']) {
				const filter = status ? { propertyStatus: status } : {};
				roundTrip(property({ item: 'a b/c', ...roam, filter }));
				roundTrip(property({ item: 'X', ...roam, filter, box: BOX }));
			}
		}
	});
});

describe('reading', () => {
	test('a geo wins over roam, and an item has no geo', () => {
		const both = property({ geo: geo('tx/austin'), roam: true });
		assert.equal(buildLink(both), '/property/tx/austin');
		assert.equal(buildLink({ ...both, item: 'X' }), '/property/detail_X/search');
	});
	test('full url, trailing slash, hash, old geo characters', () => {
		const search = property({ geo: geo('mo/st-louis'), filter: { bed: { min: 2 } } });
		for (const url of [
			'https://example.com/property/mo/st.-louis/?bed=2_#map',
			'/property/MO/St.%20Louis?bed=2_',
		]) {
			assert.deepEqual(parseLink(url), search, url);
		}
	});
	test('the type name is read in any case', () => {
		assert.deepEqual(parseLink('/Property/tx/austin'), parseLink('/property/tx/austin'));
		assert.equal(buildLink(parseLink('/PROPERTY/search/SOLD')), '/property/search/sold');
	});
	test('the path word wins; a query status is read when the path has none', () => {
		const read = (url) => parseLink(url).filter.propertyStatus;
		assert.equal(read('/property/tx/austin/rentals?propertyStatus[]=sold'), 'rental');
		assert.equal(read('/property/tx/austin?propertyStatus[]=sold'), 'sold');
	});
	test('box: any order, all three or none', () => {
		const url = '/property/search?zoom=13&sw=30.2,-97.8&ne=30.3,-97.6';
		assert.deepEqual(parseLink(url).box, BOX);
		assert.equal(parseLink('/property/search?zoom=13').box, undefined);
		assert.equal(parseLink('/property/search?ne=30.3,-97.6&sw=30.2,-97.8').box, undefined);
	});
	test('not a search or item link', () => {
		for (const url of [
			'',
			'/',
			'/geo',
			'/history/tx',
			'/property',
			'/property/sold',
			'/property/sitemap',
			'/property/sitemap/tx/austin',
			'/property/trends/tx/austin',
			'/property/austin-tx',
			'/property/tx/search',
			'/property/tx//austin',
			'/property/tx/...',
			'/property/tx/sold/austin',
			'/property/tx/austin/foo',
			'/property/tx/detail_X',
			'/property/tx/austin/detail_X',
			'/property/detail_',
			'/property/detail_X/photos',
			'/property/search/tx',
			'/property/%',
		]) {
			assert.equal(parseLink(url), null, url);
		}
	});
	test('malformed escapes never throw', () => {
		assert.equal(parseLink('/property/detail_%E0%A4%A').item, '%E0%A4%A');
		for (const url of ['/property/tx/%zz', '/property/search?bed=%&ne=%E0', '/%/%?%=%']) {
			assert.doesNotThrow(() => parseLink(url), url);
		}
	});
	test('unknown type cannot be built', () => {
		assert.throws(() => buildLink({ type: 'nope', filter: {} }));
	});
});

/** Links of the baseline that do not come back as written, with the reason. */
const EXCEPTIONS = {
	'/property': 'no place and no `search`: not a search link',
	'/property/sold': 'status without a place or `search`',
	'/property/austin-tx': 'old city-state form, not a geo path',
	'/property/tx/austin/detail_X?bed=2_': 'item under a geo (old form, 301 to the item)',
	'/property/detail_X/': 'trailing slash is not written',
	'/property/mo/st.-louis/sold': 'old geo characters are cleaned (`st-louis`)',
	'/property/detail_X/search/sold?zoom=13': 'a box is all three or none: lone zoom dropped',
	'/property/tx/austin/sold?ne=30.3%2C-97.6&sw=30.2%2C-97.8&zoom=13':
		'hand-typed box, rewritten with 4 decimals',
	'/property/tx/austin?propertyStatus[]=rentals': 'bad status value is ignored',
};

test('baseline links are rebuilt as they are', () => {
	const rows = JSON.parse(readFileSync(new URL('./fixtures/links.json', import.meta.url)));
	const links = new Set();
	const collect = (value) => {
		if (typeof value === 'string') {
			const link = value.replace(/^https:\/\/example\.com/, '');
			// sitemap and trends pages are not search links
			if (/^\/property(?!\/(sitemap|trends)\b)([/?]|$)/.test(link)) links.add(link);
		} else if (value && typeof value === 'object') {
			Object.values(value).forEach(collect);
		}
	};
	rows.forEach((row) => collect(row.expected));
	const different = [...links]
		.filter((link) => !/propertyStatus(%5B%5D|\[\])?=(sold|rental)(&|$)/.test(link))
		.filter((link) => {
			const search = parseLink(link);
			return !search || buildLink(search) !== link;
		});
	assert.deepEqual(different.sort(), Object.keys(EXCEPTIONS).sort());

	// a status in the query moves into the path
	for (const link of links) {
		const match = link.match(/propertyStatus(?:%5B%5D|\[\])?=(sold|rental)(?:&|$)/);
		const search = match && parseLink(link);
		if (search) {
			const rebuilt = buildLink(search);
			assert.ok(!rebuilt.includes('propertyStatus'), rebuilt);
			assert.match(rebuilt, /\/(sold|rentals)(\?|$)/);
		}
	}
});

test('random round trip', () => {
	let seed = 20261223;
	const random = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
	const int = (max) => Math.floor(random() * max);
	const pick = (list) => list[int(list.length)];
	const some = (list) => {
		const chosen = list.filter(() => random() < 0.4);
		return chosen.length ? chosen : [pick(list)];
	};
	const value = (field) => {
		if (field.kind === 'range') {
			const min = int(1000);
			return pick([{ min }, { max: min }, { min, max: min + int(1000) }]);
		}
		if (field.kind === 'number') return int(100);
		if (field.kind === 'flag') return true;
		if (field.kind === 'many') return some(field.values);
		if (field.kind === 'ids') return some(['a', 'B 2', 'c/d', 'e,f', 'g%h', 'i+j&k']);
		return pick(field.values);
	};
	const point = (base) => Number((base + int(1000) / 10000).toFixed(4));
	const box = () => ({
		ne: { lat: point(31), lng: point(-97) },
		sw: { lat: point(30), lng: point(-98) },
		zoom: int(23),
	});

	for (let i = 0; i < 3000; i++) {
		const filter = {};
		for (const field of PROPERTY_FIELDS) {
			if (random() < 0.25) filter[field.key] = value(field);
		}
		const kind = pick(['geo', 'roam', 'item']);
		const search = property({ filter });
		if (kind === 'geo') search.geo = geo(pick(Object.values(GEOS)));
		if (kind === 'roam') search.roam = true;
		if (kind === 'item') {
			search.item = pick(['1', 'a b', 'x/y', 'ü?#']);
			if (random() < 0.5) search.roam = true;
		}
		if (random() < 0.5) search.box = box();
		roundTrip(search);
	}
});

test('filterQueryOf: a filter link keeps its status on the POI and school links', () => {
	const austin = { name: 'Austin', state: 'TX', path: 'tx/austin', type: 'city' };
	const link = (...filters) => {
		const chips = filters.map((filter, i) => ({
			id: `c${i}`,
			label: `c${i}`,
			start: i,
			dimension: { type: 'filter', filter },
		}));
		return buildFilterLinks({ chips }, austin)[0].href;
	};
	const sold = { searchPropertyStatus: 'INACTIVE' };
	const school = { id: '11', name: 'Elsa', city: 'Austin', state: 'TX' };
	for (const [href, word, filter] of [
		[link(sold), 'sold', { propertyStatus: 'sold' }],
		[link({ searchPropertyStatus: 'FOR_RENT' }), 'rentals', { propertyStatus: 'rental' }],
		[
			link(sold, { minBed: 3 }, { maxPrice: 500000 }),
			'sold',
			{ propertyStatus: 'sold', bed: { min: 3 }, price: { max: 500000 } },
		],
	]) {
		const query = filterQueryOf(href);
		const poi = poiHref({ id: 'p1', lat: 30.27, lng: -97.74 }, 3, query);
		const card = mapSchoolToArticle(school, query).href;
		assert.ok(poi.startsWith(`/property/search/${word}?`), poi);
		assert.equal(card.split('?')[0], `/property/tx/austin/11_school/${word}`);
		assert.deepEqual(parseLink(poi).filter, { poi: ['p1'], ...filter });
		assert.deepEqual(parseLink(card).filter, filter);
	}
	for (const href of [link(), '/property/tx/austin?zoom=13', '/geo?bed=3_', '']) {
		assert.equal(filterQueryOf(href), '', href);
	}
});
