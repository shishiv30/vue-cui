import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildGeoPacks, unpackGeoRows, searchGeoItems, parseGeoQuery } from '../helpers/geoQuery.js';

const data = {
	state: [{ state: 'CA', name: 'California', path: 'ca', population: '39000000' }],
	county: [{ state: 'CA', county: 'San Luis Obispo County', path: 'ca/slo-county', population: '280000' }],
	city: [
		{ state: 'CA', city: 'San Luis Obispo', county: 'San Luis Obispo County', path: 'ca/san-luis-obispo', population: '47000' },
		{ state: 'CA', city: 'San Diego', path: 'ca/san-diego', population: '1380000' },
	],
	zipcode: [{ state: 'CA', zipcode: '93401', city: 'San Luis Obispo', path: 'ca/93401', population: '28000' }],
	neighborhood: [],
};
const packs = buildGeoPacks(data);
const items = unpackGeoRows('CA', packs.CA);

test('pack groups rows by state', () => assert.equal(packs.CA.length, 5));

test('noisy query keeps place words, zip and state', () => {
	const q = parseGeoQuery('2br homes for sale near san luis obispo ca 93401 cheap');
	assert.deepEqual(q.words, ['san', 'luis', 'obispo', 'ca']);
	assert.equal(q.zip, '93401');
	assert.equal(q.state, 'ca');
});

test('noisy query finds zip, city and county', () => {
	const groups = searchGeoItems(items, '2br homes for sale near san luis obispo ca 93401 cheap');
	const first = Object.fromEntries(groups.map((g) => [g.type, g.items[0].name]));
	assert.equal(first.zipcode, '93401');
	assert.equal(first.city, 'San Luis Obispo');
	assert.equal(first.county, 'San Luis Obispo County');
});

test('prefix on last word', () => {
	const city = searchGeoItems(items, 'san lu').find((g) => g.type === 'city');
	assert.equal(city.items[0].name, 'San Luis Obispo');
});

test('junk returns nothing', () => assert.deepEqual(searchGeoItems(items, 'asdf qwer'), []));
