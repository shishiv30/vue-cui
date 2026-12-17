import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import {
	createPropertySpaRegExp,
	matchPropertySpaRoute,
	matchPropertySpaServerRoute,
	PROPERTY_SPA_ROUTE_ORDER,
	listingSearchFromPath,
	geoPathFromPath,
	propertyListingHref,
} from '../helpers/routes/propertySpaRoutes.js';

describe('matchPropertySpaRoute', () => {
	test('listing id is not a path segment', () => {
		const m = matchPropertySpaRoute('/property/tx/78664/');
		assert.equal(m?.id, 'geo');
		assert.equal(m?.params.tail, '/tx/78664/');
	});

	test('path coordinates do not match any route', () => {
		assert.equal(matchPropertySpaRoute('/property/tx/austin/@30.2672,-97.7431'), null);
	});

	test('geo grid paths', () => {
		const m = matchPropertySpaRoute('/property/tx/austin');
		assert.equal(m?.id, 'geo');
		assert.equal(m?.params.tail, '/tx/austin');
	});

	test('geo county slug', () => {
		const m = matchPropertySpaRoute('/property/tx/williamson_county');
		assert.equal(m?.id, 'geo');
		assert.equal(m?.params.tail, '/tx/williamson_county');
	});

	test('map viewport is query only: the path stays a geo path', () => {
		const path = '/property/tx/austin';
		assert.equal(matchPropertySpaRoute(path)?.id, 'geo');
		assert.equal(matchPropertySpaServerRoute(path), 'geo');
	});

	test('grid path does not match detail', () => {
		assert.equal(matchPropertySpaRoute('/property/tx/austin')?.id, 'geo');
		assert.notEqual(matchPropertySpaRoute('/property/tx/austin')?.id, 'detail');
	});

	test('sitemap path matches geo regex (excluded by registration order on server)', () => {
		const m = matchPropertySpaRoute('/property/sitemap');
		assert.equal(m?.id, 'geo');
	});
});

describe('trends route', () => {
	test('trends before geo', () => {
		const m = matchPropertySpaRoute('/property/trends/tx/austin');
		assert.equal(m?.id, 'trends');
		assert.equal(m?.params.state, 'tx');
		assert.equal(m?.params.place, 'austin');
	});

	test('zip and neighborhood places', () => {
		assert.equal(matchPropertySpaRoute('/property/trends/tx/78704')?.params.place, '78704');
		assert.equal(
			matchPropertySpaRoute('/property/trends/tx/austin/zilker')?.params.place,
			'austin/zilker',
		);
	});

	test('search paths stay geo', () => {
		assert.equal(matchPropertySpaRoute('/property/tx/austin')?.id, 'geo');
		assert.equal(matchPropertySpaRoute('/property/tx/austin/zilker')?.id, 'geo');
	});
});

describe('createPropertySpaRegExp parity', () => {
	test('route order is trends, geo', () => {
		assert.deepEqual(PROPERTY_SPA_ROUTE_ORDER, ['trends', 'geo']);
	});

	test('first matching rule in order for ambiguous checks', () => {
		const vectors = [['/property/tx/austin', 'geo']];
		for (const [path, expected] of vectors) {
			assert.equal(matchPropertySpaRoute(path)?.id, expected, path);
		}
	});
});

describe('server geo catch-all charset', () => {
	test('path coordinates do not match the geo regex', () => {
		const geo = createPropertySpaRegExp('geo');
		assert.ok(!geo.test('/property/tx/austin/@30.5,-97.5'));
	});
});

describe('listing search tail', () => {
	test('parses id, /search and status', () => {
		assert.deepEqual(listingSearchFromPath('/property/detail_X'), {
			id: 'X',
			roam: false,
			status: '',
		});
		assert.deepEqual(listingSearchFromPath('/property/detail_X/sold'), {
			id: 'X',
			roam: false,
			status: 'sold',
		});
		assert.deepEqual(listingSearchFromPath('/property/detail_X/search/rentals'), {
			id: 'X',
			roam: true,
			status: 'rental',
		});
		assert.equal(listingSearchFromPath('/property/tx/austin'), null);
	});

	test('builds the listing url back', () => {
		assert.equal(propertyListingHref('X'), '/property/detail_X');
		assert.equal(propertyListingHref('X', { status: 'rental' }), '/property/detail_X/rentals');
		assert.equal(
			propertyListingHref('X', { roam: true, status: 'sold' }),
			'/property/detail_X/search/sold',
		);
	});
});

describe('geoPathFromPath', () => {
	test('a bare listing url has no geo path (the list falls back to its zip)', () => {
		assert.equal(geoPathFromPath('/property/detail_abc'), '');
		assert.equal(geoPathFromPath('/property/detail_abc/search/sold'), '');
	});
	test('a listing under a geo keeps the geo', () => {
		assert.equal(geoPathFromPath('/property/ca/sf/detail_abc'), 'ca/sf');
		assert.equal(geoPathFromPath('/property/ca/sf/detail_abc/sold'), 'ca/sf');
	});
});
