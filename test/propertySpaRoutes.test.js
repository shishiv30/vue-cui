import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import {
	createPropertySpaRegExp,
	matchPropertySpaRoute,
	matchPropertySpaServerRoute,
	PROPERTY_SPA_ROUTE_ORDER,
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
		const vectors = [
			['/property/tx/austin', 'geo'],
		];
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
