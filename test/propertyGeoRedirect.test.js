import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import {
	canonicalPropertyUrl,
	getCanonicalPropertyGeoRedirectPath,
} from '../helpers/routes/propertySpaRoutes.js';
import { getGeoData, initialGeoData } from '../data/index.js';

describe('getCanonicalPropertyGeoRedirectPath', () => {
	test('city / state swap', () => {
		assert.equal(getCanonicalPropertyGeoRedirectPath('/austin/tx'), '/property/tx/austin');
		assert.equal(getCanonicalPropertyGeoRedirectPath('round-rock/tx'), '/property/tx/round-rock');
	});
	test('single segment city-state hyphen', () => {
		assert.equal(getCanonicalPropertyGeoRedirectPath('austin-tx'), '/property/tx/austin');
		assert.equal(getCanonicalPropertyGeoRedirectPath('/san-mateo-ca'), '/property/ca/san-mateo');
	});
	test('SOA county slug', () => {
		assert.equal(
			getCanonicalPropertyGeoRedirectPath('/san-mateo-county-ca'),
			'/property/ca/san-mateo_county',
		);
		assert.equal(
			getCanonicalPropertyGeoRedirectPath('los-angeles-county-ca'),
			'/property/ca/los-angeles_county',
		);
	});
	test('SOA city-state + neighborhood', () => {
		assert.equal(
			getCanonicalPropertyGeoRedirectPath('/san-mateo-ca/pacific-heights'),
			'/property/ca/san-mateo/pacific-heights_neighborhood',
		);
		assert.equal(
			getCanonicalPropertyGeoRedirectPath('san-mateo-ca/neighborhoodxxxx'),
			'/property/ca/san-mateo/neighborhoodxxxx_neighborhood',
		);
	});
	test('no redirect when already canonical state/city', () => {
		assert.equal(getCanonicalPropertyGeoRedirectPath('tx/austin'), null);
		assert.equal(getCanonicalPropertyGeoRedirectPath('ca/san-mateo'), null);
	});
	test('no redirect for ambiguous or unknown', () => {
		assert.equal(getCanonicalPropertyGeoRedirectPath('foo/bar/baz'), null);
		assert.equal(getCanonicalPropertyGeoRedirectPath(''), null);
	});
	test('swap not applied when first segment is SOA city-state and second is state', () => {
		// Avoid /property/tx/san-mateo-ca garbage: second segment is a state code
		assert.equal(getCanonicalPropertyGeoRedirectPath('san-mateo-ca/tx'), null);
	});
});

describe('canonicalPropertyUrl', () => {
	const moves = (url, target) => {
		assert.equal(canonicalPropertyUrl(url), target, url);
		assert.equal(canonicalPropertyUrl(target), target, `second pass of ${url}`);
	};

	test('old forms move in one hop', () => {
		moves('/property/search?propertyStatus[]=sold&zoom=13', '/property/search/sold?zoom=13');
		moves('/property/austin-tx/rentals?b=1&a=2', '/property/tx/austin/rentals?b=1&a=2');
		moves('/property/austin/tx?propertyStatus=sold&x=1', '/property/tx/austin/sold?x=1');
		moves('/property/mo/st.-louis?propertyStatus[]=sold', '/property/mo/st-louis/sold');
		moves('/property/tx/austin/sold/detail_X', '/property/detail_X/sold');
		moves('/property/detail/tx/austin/X?bed=2_', '/property/detail_X?bed=2_');
		moves('/property/san-mateo-county-ca', '/property/ca/san-mateo_county');
	});

	test('pages that are not a place stay', () => {
		for (const url of [
			'/property?propertyStatus[]=sold',
			'/property/sitemap/tx',
			'/property/trends/tx',
			'/property/trends/tx/austin',
			'/property/search/sold',
		]) {
			assert.equal(canonicalPropertyUrl(url), url);
		}
	});

	test('every local geo path stays', async () => {
		await initialGeoData();
		const data = getGeoData();
		const moved = [];
		for (const key of ['state', 'county', 'city', 'zipcode', 'neighborhood']) {
			assert.ok(data[key].length, key);
			for (const { path } of data[key]) {
				for (const tail of ['', '/sold', '/rentals?bed=2_', '/']) {
					const url = `/property/${path}${tail}`;
					if (canonicalPropertyUrl(url) !== url) moved.push(url);
				}
			}
		}
		assert.deepEqual(moved.slice(0, 10), []);
	});

	test('seeded urls: stable after one hop, never off site', () => {
		const parts = ['', 'property', 'Property', 'tx', 'TX', 'austin', 'austin-tx', 'so-hi', 'az'];
		parts.push('san-mateo-county-ca', 'st.-louis', 'detail', 'detail_X', 'search', 'sold');
		parts.push('rentals', 'sitemap', 'trends', '..', '%2F%2Fevil.com', 'evil.com', "o'neil.(x)");
		const queries = ['', '?propertyStatus[]=sold', '?propertyStatus=rental&id=a%2Fb', '?x=//evil'];
		let seed = 7;
		const pick = (list) => list[(seed = (seed * 48271) % 2147483647) % list.length];
		for (let i = 0; i < 20000; i++) {
			const path = Array.from({ length: 1 + (i % 5) }, () => pick(parts)).join('/');
			const url = `${pick(['/property/', '/property/', '/', '//'])}${path}${pick(queries)}`;
			const target = canonicalPropertyUrl(url);
			if (target === url) continue;
			assert.match(target, /^\/property(\/|\?|$)/, url);
			assert.equal(canonicalPropertyUrl(target), target, url);
		}
	});
});
