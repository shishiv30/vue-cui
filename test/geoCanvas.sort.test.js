import { test } from 'node:test';
import assert from 'node:assert/strict';
import { extractQuery } from '../helpers/geoCanvas/extract.ts';
import { buildGeoIndex } from '../helpers/geoQuery.ts';
import { getFilterByQuery, getQueryStringByFilter } from '../helpers/filter.ts';

// Sort words → an intent whose filter is SOA sortColumn / sortOrder, carried as ?sort=&order=.
const EMPTY = buildGeoIndex([]);
const sortOf = (q) => {
	const chip = extractQuery(q, null, EMPTY).chips.find(
		(c) => !c.supersededBy && c.dimension?.filter?.sortColumn,
	);
	return chip && `${chip.dimension.filter.sortColumn} ${chip.dimension.filter.sortOrder}`;
};

const CASES = {
	'listPrice desc': ['find house closer to movoto sort by price high first', 'price high to low'],
	'listPrice asc': ['homes sort by price', 'cheapest first'],
	'pricePerSqft asc': [
		'best value homes',
		'good for investment',
		'homes sort by price per sqft',
		'bang for the buck',
		'undervalued homes',
	],
	'pricePerSqft desc': ['highest price per sqft'],
	'sqftSize desc': [
		'bigger house',
		'more space for a growing family',
		'homes sort by sqft',
		'spacious home',
	],
	'sqftSize asc': ['space enough is okay', 'small house is fine', 'cozy condo'],
	'onMarketDate desc': ['just listed homes', 'newest listings'],
};
// SOA cannot sort by yearBuilt: never a sort, never in the URL.
for (const q of ['new construction', 'homes sort by year built', 'older homes'])
	test(`sort: ${q} → none`, () => assert.ok(!sortOf(q)));
for (const [want, queries] of Object.entries(CASES))
	for (const q of queries) test(`sort: ${q} → ${want}`, () => assert.equal(sortOf(q), want));

test('sort: URL round trip per key', () => {
	for (const [key, column] of [
		['price', 'listPrice'],
		['ppsf', 'pricePerSqft'],
		['sqft', 'sqftSize'],
		['new', 'onMarketDate'],
	]) {
		assert.equal(
			getQueryStringByFilter({ sortColumn: column, sortOrder: 'asc' }),
			`sort=${key}&order=asc`,
		);
		assert.deepEqual(getFilterByQuery({ sort: key }), { sortColumn: column, sortOrder: 'desc' });
	}
	assert.deepEqual(getFilterByQuery({ sort: 'bogus' }), {});
});
