import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import {
	canonicalPropertyUrl,
	matchPropertySpaRoute,
	searchCanonicalPath,
	splitStatusFromGeoPath,
} from '../helpers/routes/propertySpaRoutes.js';

describe('canonical url', () => {
	test('splitStatusFromGeoPath', () => {
		assert.deepEqual(splitStatusFromGeoPath('az/oro-valley'), {
			geoPath: 'az/oro-valley',
			status: '',
		});
		assert.deepEqual(splitStatusFromGeoPath('az/oro-valley/sold'), {
			geoPath: 'az/oro-valley',
			status: 'sold',
		});
		assert.deepEqual(splitStatusFromGeoPath('az/rentals/'), { geoPath: 'az', status: 'rental' });
	});

	test('searchCanonicalPath', () => {
		assert.equal(searchCanonicalPath('az/oro-valley'), '/property/az/oro-valley');
		assert.equal(searchCanonicalPath('az/oro-valley', 'sold'), '/property/az/oro-valley/sold');
		assert.equal(searchCanonicalPath('az/oro-valley', 'rental'), '/property/az/oro-valley/rentals');
	});

	test('legacy propertyStatus query redirects into the path', () => {
		assert.equal(
			canonicalPropertyUrl('/property/az/oro-valley?propertyStatus[]=rental&bed=2'),
			'/property/az/oro-valley/rentals?bed=2',
		);
		assert.equal(
			canonicalPropertyUrl(
				'/property/az/oro-valley?ne=1,2&sw=0,1&zoom=9&propertyStatus%5B%5D=sold',
			),
			'/property/az/oro-valley/sold?ne=1%2C2&sw=0%2C1&zoom=9',
		);
		assert.equal(
			canonicalPropertyUrl('/property/az/oro-valley/sold?bed=2'),
			'/property/az/oro-valley/sold?bed=2',
		);
	});

	test('listing urls move to /property/detail_<id>', () => {
		assert.equal(canonicalPropertyUrl('/property/az/85755/detail_X'), '/property/detail_X');
		assert.equal(
			canonicalPropertyUrl('/property/az/oro-valley/sold/detail_X'),
			'/property/detail_X/sold',
		);
		assert.equal(canonicalPropertyUrl('/property/detail/az/oro-valley/X'), '/property/detail_X');
		assert.equal(canonicalPropertyUrl('/property/detail/X'), '/property/detail_X');
		assert.equal(canonicalPropertyUrl('/property/az/oro-valley?id=X'), '/property/detail_X');
		assert.equal(canonicalPropertyUrl('/property/detail_X'), '/property/detail_X');
	});

	test('listing search tails and query stay', () => {
		const urls = [
			'/property/detail_X/sold?bed=2',
			'/property/detail_X/rentals?ne=1,2&sw=0,1&zoom=12',
			'/property/detail_X/search/sold?ne=1,2&sw=0,1&zoom=12',
		];
		urls.forEach((url) => assert.equal(canonicalPropertyUrl(url), url));
	});

	test('path coordinates no longer match', () => {
		assert.equal(matchPropertySpaRoute('/property/az/oro-valley/sold/@1,2'), null);
	});
});
