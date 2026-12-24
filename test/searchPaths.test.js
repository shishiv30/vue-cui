import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import {
	isRoamPath,
	listingHrefFrom,
	searchApiUrl,
	searchPathWithStatus,
} from '../helpers/routes/propertySpaRoutes.js';

describe('search path helpers', () => {
	test('isRoamPath', () => {
		assert.ok(isRoamPath('/property/search'));
		assert.ok(isRoamPath('/property/detail_X/search/sold'));
		assert.ok(!isRoamPath('/property/tx/austin'));
	});

	test('listingHrefFrom takes the list search', () => {
		const from = (path) => listingHrefFrom('/property/detail_X', path);
		assert.equal(from('/property/tx/austin'), '/property/detail_X');
		assert.equal(from('/property/search/sold'), '/property/detail_X/search/sold');
		assert.equal(from('/property/tx/austin/rentals'), '/property/detail_X/rentals');
		assert.equal(from('/property/sold'), '/property/detail_X/sold');
		assert.equal(from('/'), '/property/detail_X');
	});

	test('listingHrefFrom keeps the tail of the listing url', () => {
		assert.equal(
			listingHrefFrom('/property/detail_X/sold', '/property/search'),
			'/property/detail_X/sold',
		);
	});

	test('searchPathWithStatus', () => {
		assert.equal(searchPathWithStatus('/property/tx/austin', 'sold'), '/property/tx/austin/sold');
		assert.equal(searchPathWithStatus('/property/tx/austin/sold', ''), '/property/tx/austin');
		assert.equal(
			searchPathWithStatus('/property/search/sold', 'rental'),
			'/property/search/rentals',
		);
		assert.equal(searchPathWithStatus('/property/sold', ''), '/property');
		assert.equal(searchPathWithStatus('/property', 'sold'), '/property/sold');
	});

	test('searchApiUrl', () => {
		assert.equal(
			searchApiUrl('/property/tx/austin/sold?bed=3_&utm_source=a'),
			'/api/property/search/tx/austin/sold?bed=3_&utm_source=a',
		);
		assert.equal(
			searchApiUrl('/property/search/rentals?zoom=13'),
			'/api/property/search?zoom=13&propertyStatus%5B%5D=rental',
		);
		assert.equal(searchApiUrl('/property/tx/austin/foo/'), '/api/property/search/tx/austin/foo');
		assert.equal(searchApiUrl('/property?bed=3_'), null);
		assert.equal(searchApiUrl('/property/trends/tx/austin'), null);
	});
});
