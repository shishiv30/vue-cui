import { test } from 'node:test';
import assert from 'node:assert/strict';
import { extractQuery } from '../helpers/geoCanvas/extract.ts';
import { buildGeoIndex } from '../helpers/geoQuery.ts';
import { getFilterByQuery, getQueryStringByFilter } from '../helpers/filter.ts';
import { toSoaFilter } from '../server/soa/listing/map.js';

// Sort words → an intent whose filter is sort / order, carried as ?sort=&order=.
const EMPTY = buildGeoIndex([]);
const sortOf = (q) => {
	const chip = extractQuery(q, null, EMPTY).chips.find(
		(c) => !c.supersededBy && c.dimension?.filter?.sort,
	);
	return chip && `${chip.dimension.filter.sort} ${chip.dimension.filter.order}`;
};

const CASES = {
	'price desc': ['find house closer to movoto sort by price high first', 'price high to low'],
	'price asc': ['homes sort by price', 'cheapest first'],
	'ppsf asc': [
		'best value homes',
		'good for investment',
		'homes sort by price per sqft',
		'bang for the buck',
		'undervalued homes',
	],
	'ppsf desc': ['highest price per sqft'],
	'sqft desc': [
		'bigger house',
		'more space for a growing family',
		'homes sort by sqft',
		'spacious home',
	],
	'sqft asc': ['space enough is okay', 'small house is fine', 'cozy condo'],
	'new desc': ['just listed homes', 'newest listings'],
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
		assert.equal(getQueryStringByFilter({ sort: key, order: 'asc' }), `sort=${key}&order=asc`);
		assert.deepEqual(getFilterByQuery({ sort: key }), { sort: key, order: 'desc' });
		assert.equal(toSoaFilter(getFilterByQuery({ sort: key })).sortColumn, column);
	}
	assert.deepEqual(getFilterByQuery({ sort: 'bogus' }), {});
});
