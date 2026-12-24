import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { getFilterByQuery } from '../helpers/filter.js';
import { getSearchHousePayload, toSoaFilter } from '../server/soa/listing/map.js';

try {
	process.loadEnvFile('.env.local');
} catch {}

const GEO = { zipcode: '95125', state: 'CA', type: 'zipcode' };
const body = (query) => getSearchHousePayload(GEO, toSoaFilter(getFilterByQuery(query)));

// nearbysearch/v2 answers 400 to a JSON boolean on these flags; it takes 1 / 0.
const NUMERIC_FLAGS = [
	'hasPhoto',
	'isNewConstruction',
	'isOpenHousesOnly',
	'isNewListingsOnly',
	'isReducedPrice',
	'isDistressed',
	'isVirtualTourLinkOnly',
];

describe('search body: base', () => {
	test('geo only', () => {
		assert.deepEqual(body({}), { input: '95125 CA', searchType: 'ZIPCODE' });
	});
});

describe('search body: flags are numeric', () => {
	for (const [param, field] of [
		['photo', 'hasPhoto'],
		['construction', 'isNewConstruction'],
		['openhouse', 'isOpenHousesOnly'],
	]) {
		test(`${param} -> ${field}: 1`, () => {
			assert.equal(body({ [param]: 'true' })[field], 1);
		});
	}

	test('no flag is ever a boolean', () => {
		const all = body({ photo: 'true', construction: 'true', openhouse: 'true' });
		for (const key of NUMERIC_FLAGS) {
			assert.notEqual(typeof all[key], 'boolean', key);
		}
	});

	test('every flag key converts true/false to 1/0', () => {
		for (const key of NUMERIC_FLAGS) {
			const on = getSearchHousePayload(GEO, { [key]: true });
			const off = getSearchHousePayload(GEO, { [key]: false });
			assert.equal(on[key], 1, key);
			assert.equal(off[key], 0, key);
		}
	});

	test('hasVideo and other fields pass through untouched', () => {
		const out = getSearchHousePayload(GEO, { hasVideo: true, minPrice: 1 });
		assert.equal(out.hasVideo, true);
		assert.equal(out.minPrice, 1);
	});
});

describe('search body: ranges, types, paging', () => {
	test('ranges', () => {
		const out = body({ price: '100_200', bed: '2_', bath: '_3', sqft: '1000_2000' });
		assert.equal(out.minPrice, 100);
		assert.equal(out.maxPrice, 200);
		assert.equal(out.minBed, 2);
		assert.equal(out.maxBath, 3);
		assert.equal(out.minSqft, 1000);
		assert.equal(out.maxSqft, 2000);
	});

	test('property types', () => {
		assert.deepEqual(body({ 'propertyType[]': ['condo', 'single_family'] }).propertyTypes, [
			'CONDO',
			'SINGLE_FAMILY_HOUSE',
		]);
	});

	test('paging', () => {
		const out = body({ size: '20', index: '2' });
		assert.equal(out.maxCountPerPage, 20);
		assert.equal(out.pageIndex, 2);
	});
});

describe('search body: status', () => {
	test('for sale sends no status', () => {
		assert.equal(body({}).searchPropertyStatus, undefined);
	});

	test('sold', () => {
		assert.equal(body({ 'propertyStatus[]': 'sold' }).searchPropertyStatus, 'INACTIVE');
	});

	test('rental', () => {
		const out = body({ 'propertyStatus[]': 'rental' });
		assert.equal(out.searchPropertyStatus, 'FOR_RENT');
		assert.equal(out.isRental, 1);
	});

	test('isRental only for rental', () => {
		assert.equal(body({}).isRental, undefined);
		assert.equal(body({ 'propertyStatus[]': 'sold' }).isRental, undefined);
	});

	test('rental drops construction and open house, keeps photo as 1', () => {
		const out = body({
			'propertyStatus[]': 'rental',
			photo: 'true',
			construction: 'true',
			openhouse: 'true',
		});
		assert.equal(out.hasPhoto, 1);
		assert.equal(out.isNewConstruction, undefined);
		assert.equal(out.isOpenHousesOnly, undefined);
	});

	test('sold drops construction and open house', () => {
		const out = body({ 'propertyStatus[]': 'sold', construction: 'true', openhouse: 'true' });
		assert.equal(out.isNewConstruction, undefined);
		assert.equal(out.isOpenHousesOnly, undefined);
	});
});

describe('search body: all filters together', () => {
	test('combined body is JSON-safe with numeric flags', () => {
		const out = body({
			price: '1_2',
			bed: '1_',
			'propertyType[]': ['condo'],
			'propertyStatus[]': 'rental',
			photo: 'true',
		});
		const json = JSON.parse(JSON.stringify(out));
		assert.equal(json.hasPhoto, 1);
		assert.equal(json.searchPropertyStatus, 'FOR_RENT');
		assert.equal(json.searchType, 'ZIPCODE');
	});
});
