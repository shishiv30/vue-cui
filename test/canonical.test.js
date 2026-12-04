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
		assert.deepEqual(splitStatusFromGeoPath('az/oro-valley/sold/@1,2'), {
			geoPath: 'az/oro-valley/@1,2',
			status: 'sold',
		});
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
			canonicalPropertyUrl('/property/az/oro-valley/@1,2?propertyStatus%5B%5D=sold'),
			'/property/az/oro-valley/sold/@1,2',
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
			'/property/detail_X',
		);
		assert.equal(canonicalPropertyUrl('/property/detail/az/oro-valley/X'), '/property/detail_X');
		assert.equal(canonicalPropertyUrl('/property/detail/X'), '/property/detail_X');
		assert.equal(canonicalPropertyUrl('/property/az/oro-valley?id=X'), '/property/detail_X');
		assert.equal(canonicalPropertyUrl('/property/detail_X'), '/property/detail_X');
	});

	test('map route accepts status before coords', () => {
		const match = matchPropertySpaRoute('/property/az/oro-valley/sold/@1,2');
		assert.equal(match?.id, 'map');
		assert.equal(match?.params.status, 'sold');
	});
});
