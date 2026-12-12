// Filter round trip: URL query → server fields → hydrated page state → dropdown value → URL query.
// Every step that touches the filter is in the chain, so a field dropped anywhere fails here.
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { getFilterByDropdown, getFilterByQuery, getQueryByFilter } from '../helpers/filter.ts';
import { filterFields } from '../server/page/filter.ts';
import { toDropdownFields } from '../server/utils/propertyPageState.ts';
import { groupDropdownValueFromFields } from '../client/src/components/groupdropdownModel.ts';

/** What the page shows for a URL query: the dropdown value after hydration. */
function dropdownValueOf(query) {
	const fields = toDropdownFields({ data: { fields: filterFields(getFilterByQuery(query)) } });
	return groupDropdownValueFromFields(fields);
}

/** The URL query the page builds back from what it shows. */
function roundTrip(query) {
	return getQueryByFilter(getFilterByDropdown(dropdownValueOf(query)));
}

// Every case the filter bar can express. Each must survive the round trip unchanged.
const CASES = {
	'no filter': {},
	'bed min': { bed: '2_' },
	'bed max': { bed: '_3' },
	'bed min and max': { bed: '1_3' },
	'bed 0': { bed: '0_' },
	'bath min': { bath: '2_' },
	'bed and bath min (DS: /property/ny?bed=2_&bath=2_)': { bed: '2_', bath: '2_' },
	'price min': { price: '250000_' },
	'price max': { price: '_1000000' },
	'price min and max': { price: '500000_2000000' },
	'sqft min': { sqft: '1000_' },
	'sqft min and max': { sqft: '1500_3000' },
	'lot min': { lot: '10890_' },
	'lot max': { lot: '_43560' },
	'year min': { year: '2000_' },
	'year min and max': { year: '1950_2010' },
	'hoa max': { hoa: '_300' },
	'hoa 0 (no HOA)': { hoa: '_0' },
	'one type': { 'propertyType[]': ['condo'] },
	'many types': { 'propertyType[]': ['single_family', 'condo', 'land'] },
	'every type': {
		'propertyType[]': ['single_family', 'condo', 'multi_family', 'mobile', 'land', 'other'],
	},
	sold: { 'propertyStatus[]': 'sold' },
	rental: { 'propertyStatus[]': 'rental' },
	'photo tag': { photo: 'true' },
	'new construction tag': { construction: 'true' },
	'open house tag': { openhouse: 'true' },
	'all tags': { photo: 'true', construction: 'true', openhouse: 'true' },
	'sold with photo': { 'propertyStatus[]': 'sold', photo: 'true' },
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
	},
};

describe('filter round trip (URL → page → URL)', () => {
	for (const [name, query] of Object.entries(CASES)) {
		test(name, () => {
			assert.deepEqual(roundTrip(query), query);
		});
	}
});

describe('filter shown on the page', () => {
	test('bed=2_&bath=2_ shows 2+ for bed and bath', () => {
		const value = dropdownValueOf({ bed: '2_', bath: '2_' });
		assert.deepEqual(value.bed, ['2', '']);
		assert.deepEqual(value.bath, ['2', '']);
		assert.deepEqual(value.price, ['', '']);
	});

	test('no query shows empty ranges, nothing checked, for sale', () => {
		assert.deepEqual(dropdownValueOf({}), {
			price: ['', ''],
			bed: ['', ''],
			bath: ['', ''],
			sqft: ['', ''],
			lot: ['', ''],
			year: ['', ''],
			hoa: ['', ''],
			propertyType: [],
			propertyStatus: '',
			tags: [],
		});
	});

	test('tags use their url keys', () => {
		assert.deepEqual(dropdownValueOf({ photo: 'true', openhouse: 'true' }).tags, [
			'photo',
			'openhouse',
		]);
	});

	test('sold drops construction and open house (off market)', () => {
		const value = dropdownValueOf({
			'propertyStatus[]': 'sold',
			construction: 'true',
			openhouse: 'true',
		});
		assert.equal(value.propertyStatus, 'sold');
		assert.deepEqual(value.tags, []);
		assert.deepEqual(roundTrip({ 'propertyStatus[]': 'sold', construction: 'true' }), {
			'propertyStatus[]': 'sold',
		});
	});

	test('a value off the stops snaps to the nearest stop', () => {
		assert.deepEqual(dropdownValueOf({ price: '260000_' }).price, ['250000', '']);
	});

	test('bad values are ignored', () => {
		assert.deepEqual(
			roundTrip({ bed: 'abc', bath: '2', price: '1_2_3', 'propertyType[]': ['castle'] }),
			{},
		);
	});
});

describe('filter fields stay in step', () => {
	test('every range field carries its selected value to the page', () => {
		const fields = toDropdownFields({ data: { fields: filterFields({}) } });
		for (const field of fields.filter((item) => item.type === 'range')) {
			assert.ok(Array.isArray(field.value), `${field.id} has no value`);
		}
	});

	test('year labels are plain, not 2,000', async () => {
		const { formatStop } = await import('../client/src/components/sliderScale.ts');
		assert.equal(formatStop('2000', 'year'), '2000');
	});

	test('every dropdown field id is a known filter key', () => {
		const ids = filterFields({}).map((field) => field.id);
		const value = Object.fromEntries(ids.map((id) => [id, id === 'propertyStatus' ? '' : []]));
		// An unknown id would be dropped silently; known ids map back through getFilterByDropdown.
		assert.deepEqual(ids, [
			'price',
			'bed',
			'bath',
			'sqft',
			'lot',
			'year',
			'hoa',
			'propertyType',
			'propertyStatus',
			'tags',
		]);
		assert.deepEqual(getFilterByDropdown(value), {});
	});
});

test('townhouse is condo upstream: the page shows condo', () => {
	assert.deepEqual(roundTrip({ 'propertyType[]': ['townhouse'] }), { 'propertyType[]': ['condo'] });
});
