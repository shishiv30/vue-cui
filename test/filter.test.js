import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { getFilterByQuery, getQueryByFilter, getQueryStringByFilter } from '../helpers/filter.js';
import { fromSoaFilter, toSoaFilter } from '../server/soa/listing/map.js';

describe('getFilterByQuery', () => {
	test('parses ranges with an open side', () => {
		const filter = getFilterByQuery({
			price: '222_3333',
			bed: '_3',
			bath: '1_',
		});
		assert.deepEqual(filter, {
			price: { min: 222, max: 3333 },
			bed: { max: 3 },
			bath: { min: 1 },
		});
		assert.deepEqual(toSoaFilter(filter), {
			minPrice: 222,
			maxPrice: 3333,
			maxBed: 3,
			minBath: 1,
		});
	});

	test('reads lowercase multi and status values', () => {
		const filter = getFilterByQuery({
			'propertyType[]': ['single_family', 'condo'],
			'propertyStatus[]': 'sold',
		});
		assert.deepEqual(filter.propertyType, ['single_family', 'condo']);
		assert.equal(filter.propertyStatus, 'sold');
		assert.deepEqual(toSoaFilter(filter), {
			propertyTypes: ['SINGLE_FAMILY_HOUSE', 'CONDO'],
			searchPropertyStatus: 'INACTIVE',
		});
	});

	test('omits status for for-sale and ignores unknown types', () => {
		const filter = getFilterByQuery({
			propertyType: ['land', 'castle'],
			propertyStatus: '',
		});
		assert.deepEqual(filter, { propertyType: ['land'] });
	});

	test('omits false flags and resets construction when sold or rental', () => {
		const rental = getFilterByQuery({
			photo: 'false',
			construction: 'true',
			openhouse: 'true',
			'propertyStatus[]': 'rental',
		});
		assert.deepEqual(rental, { propertyStatus: 'rental' });
		assert.deepEqual(toSoaFilter(rental), { searchPropertyStatus: 'FOR_RENT' });

		const active = getFilterByQuery({ photo: 'true', construction: 'true' });
		assert.deepEqual(toSoaFilter(active), { hasPhoto: true, isNewConstruction: true });
	});

	test('reads size and index', () => {
		const filter = getFilterByQuery({
			size: '12',
			index: '2',
		});
		assert.deepEqual(filter, { size: 12, index: 2 });
		assert.deepEqual(toSoaFilter(filter), { maxCountPerPage: 12, pageIndex: 2 });
	});
});

describe('getQueryByFilter', () => {
	test('writes lowercase values and drops off-market construction flags', () => {
		const query = getQueryByFilter({
			price: { min: 222, max: 3333 },
			bed: { max: 3 },
			bath: { min: 1 },
			propertyType: ['single_family', 'townhouse'],
			propertyStatus: 'sold',
			photo: true,
			construction: true,
			openhouse: true,
			size: 12,
			index: 2,
		});
		assert.equal(query.price, '222_3333');
		assert.equal(query.bed, '_3');
		assert.equal(query.bath, '1_');
		assert.deepEqual(query['propertyType[]'], ['single_family', 'condo']);
		assert.equal(query['propertyStatus[]'], 'sold');
		assert.equal(query.photo, 'true');
		assert.equal(query.construction, undefined);
		assert.equal(query.openhouse, undefined);
		assert.equal(query.size, '12');
		assert.equal(query.index, '2');
	});

	test('query string repeats multi-select keys', () => {
		const text = getQueryStringByFilter({
			propertyType: ['condo', 'land'],
		});
		assert.match(text, /propertyType(?:%5B%5D|\[\])=condo/);
		assert.match(text, /propertyType(?:%5B%5D|\[\])=land/);
	});
});

test('property types map to the SOA enum (no SINGLE_FAMILY / TOWNHOUSE upstream)', () => {
	const types = (q) => toSoaFilter(getFilterByQuery({ 'propertyType[]': q })).propertyTypes;
	assert.deepEqual(types(['single_family']), ['SINGLE_FAMILY_HOUSE']);
	assert.deepEqual(types(['townhouse', 'condo']), ['CONDO']);
	assert.deepEqual(types(['multi_family', 'mobile', 'land', 'other']), [
		'MULTI_FAMILY',
		'MOBILE',
		'LAND',
		'OTHER',
	]);
});

test('a filter stored with upstream words is read back in our words', () => {
	const filter = getFilterByQuery({
		price: '1_2',
		hoa: '_0',
		'propertyType[]': ['condo'],
		'propertyStatus[]': 'rental',
		photo: 'true',
		sort: 'new',
		size: '5',
		index: '2',
	});
	assert.deepEqual(fromSoaFilter({ ...toSoaFilter(filter), propertyTypes: ['condo'] }), filter);
	assert.deepEqual(fromSoaFilter(filter), filter);
});
