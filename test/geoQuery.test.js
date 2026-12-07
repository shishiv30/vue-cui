import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
	buildGeoPacks,
	buildGeoIndex,
	unpackGeoRows,
	searchGeoItems,
	parseGeoQuery,
} from '../helpers/geoQuery.js';

const data = {
	state: [{ state: 'CA', name: 'California', path: 'ca', population: '39000000' }],
	county: [
		{ state: 'CA', county: 'San Luis Obispo County', path: 'ca/slo-county', population: '280000' },
	],
	city: [
		{
			state: 'CA',
			city: 'San Luis Obispo',
			county: 'San Luis Obispo County',
			path: 'ca/san-luis-obispo',
			population: '47000',
		},
		{ state: 'CA', city: 'San Diego', path: 'ca/san-diego', population: '1380000' },
	],
	zipcode: [
		{
			state: 'CA',
			zipcode: '93401',
			city: 'San Luis Obispo',
			path: 'ca/93401',
			population: '28000',
		},
	],
	neighborhood: [],
};
const packs = buildGeoPacks(data);
const items = buildGeoIndex(unpackGeoRows('CA', packs.CA));

test('pack groups rows by state', () => assert.equal(packs.CA.length, 5));

test('noisy query keeps place words, zip and state', () => {
	const q = parseGeoQuery('2br homes for sale near san luis obispo ca 93401 cheap');
	assert.deepEqual(q.words, ['san', 'luis', 'obispo']);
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

const tx = {
	state: [{ state: 'TX', name: 'Texas', path: 'tx', population: '29000000', lat: 31, lng: -97 }],
	county: [
		{
			state: 'TX',
			county: 'Travis County',
			path: 'tx/travis_county',
			population: '1300000',
			lat: 30.3,
			lng: -97.7,
		},
		{
			state: 'TX',
			county: 'Harris County',
			path: 'tx/harris_county',
			population: '4700000',
			lat: 29.8,
			lng: -95.4,
		},
	],
	city: [
		{
			state: 'TX',
			city: 'Houston',
			county: 'Harris County',
			path: 'tx/houston',
			population: '2300000',
			lat: 29.8,
			lng: -95.4,
		},
		{
			state: 'TX',
			city: 'Austin',
			county: 'Travis County',
			path: 'tx/austin',
			population: '980000',
			lat: 30.3,
			lng: -97.7,
		},
		{
			state: 'TX',
			city: 'Texas City',
			county: 'Galveston County',
			path: 'tx/texas-city',
			population: '50000',
			lat: 29.4,
			lng: -94.9,
		},
	],
	zipcode: [
		{
			state: 'TX',
			zipcode: '78701',
			city: 'Austin',
			path: 'tx/78701',
			population: '10000',
			lat: 30.27,
			lng: -97.74,
		},
		{
			state: 'TX',
			zipcode: '78704',
			city: 'Austin',
			path: 'tx/78704',
			population: '45000',
			lat: 30.24,
			lng: -97.76,
		},
		{
			state: 'TX',
			zipcode: '77002',
			city: 'Houston',
			path: 'tx/77002',
			population: '15000',
			lat: 29.75,
			lng: -95.36,
		},
	],
	neighborhood: [],
};
const txIndex = buildGeoIndex(unpackGeoRows('TX', buildGeoPacks(tx).TX));
const group = (groups, type) => groups.find((g) => g.type === type)?.items || [];

test("state query prefills the state's biggest places", () => {
	const groups = searchGeoItems(txIndex, 'texas');
	assert.equal(group(groups, 'state')[0].name, 'Texas');
	const cities = group(groups, 'city').map((i) => i.name);
	assert.equal(cities[0], 'Texas City'); // direct name match first
	assert.deepEqual(cities.slice(1), ['Houston', 'Austin']);
	assert.ok(group(groups, 'city')[1].suggested);
	assert.deepEqual(
		group(groups, 'county').map((i) => i.name),
		['Harris County', 'Travis County'],
	);
	assert.deepEqual(
		group(groups, 'zipcode').map((i) => i.name),
		['78704', '77002', '78701'],
	);
});

test('city query prefills its zips, county and state', () => {
	const groups = searchGeoItems(txIndex, 'austin tx');
	assert.equal(group(groups, 'city')[0].name, 'Austin');
	assert.deepEqual(
		group(groups, 'zipcode')
			.slice(0, 2)
			.map((i) => i.name),
		['78704', '78701'],
	);
	assert.equal(group(groups, 'county')[0].name, 'Travis County');
	assert.equal(group(groups, 'state')[0].name, 'Texas');
});

test('zip query prefills its city and county', () => {
	const groups = searchGeoItems(txIndex, '78701');
	assert.equal(group(groups, 'zipcode')[0].name, '78701');
	assert.equal(group(groups, 'city')[0].name, 'Austin');
	assert.equal(group(groups, 'county')[0].name, 'Travis County');
	assert.equal(group(groups, 'zipcode')[1].name, '78704'); // other zips of the same city
});

test('typed state code is not a word and keeps other states out', () => {
	const q = parseGeoQuery('san jose ca');
	assert.deepEqual(q.words, ['san', 'jose']);
	assert.equal(q.state, 'ca');
	assert.deepEqual(parseGeoQuery('ca').words, ['ca']); // alone it may still be a name prefix
});

test('a match in the typed state wins over a bigger one elsewhere', () => {
	const data = {
		state: [
			{ state: 'MS', name: 'Mississippi', path: 'ms', population: '2900000' },
			{ state: 'FL', name: 'Florida', path: 'fl', population: '22000000' },
		],
		county: [],
		city: [
			{ state: 'MS', city: 'Clara', path: 'ms/clara', population: '1000' },
			{
				state: 'FL',
				city: 'Miami',
				county: 'Miami-Dade County',
				path: 'fl/miami',
				population: '440000',
			},
		],
		zipcode: [],
		neighborhood: [
			{
				state: 'FL',
				neighborhood: 'Santa Clara',
				city: 'Miami',
				path: 'fl/miami/santa-clara_neighborhood',
				population: '440000',
			},
		],
	};
	const packs = buildGeoPacks(data);
	const index = buildGeoIndex(Object.entries(packs).flatMap(([s, rows]) => unpackGeoRows(s, rows)));
	const groups = searchGeoItems(index, 'stanta clara fl');
	assert.equal(group(groups, 'state')[0].name, 'Florida');
	assert.equal(group(groups, 'city')[0].name, 'Miami'); // tiny fixture: nearest filler may add Clara MS after
});

test('an exact zip or county FIPS beats a wrong typed state', () => {
	const zipGroups = searchGeoItems(txIndex, '78701 ca');
	assert.equal(group(zipGroups, 'zipcode')[0].name, '78701');
	assert.equal(group(zipGroups, 'state')[0].name, 'Texas');
	assert.equal(group(zipGroups, 'city')[0].name, 'Austin');
	const fipsData = {
		...tx,
		county: [{ ...tx.county[0], id: '48453' }, tx.county[1]],
	};
	const fipsIndex = buildGeoIndex(unpackGeoRows('TX', buildGeoPacks(fipsData).TX));
	const fipsGroups = searchGeoItems(fipsIndex, '48453 ca');
	assert.equal(group(fipsGroups, 'county')[0].name, 'Travis County');
	assert.equal(group(fipsGroups, 'state')[0].name, 'Texas');
});

test('06085: Unionville CT zip alone, Santa Clara County CA FIPS with ca', () => {
	const data = {
		state: [
			{ state: 'CA', name: 'California', path: 'ca', population: '39000000' },
			{ state: 'CT', name: 'Connecticut', path: 'ct', population: '3600000' },
		],
		county: [
			{
				state: 'CA',
				county: 'Santa Clara County',
				id: '06085',
				path: 'ca/santa-clara_county',
				population: '1900000',
			},
		],
		city: [
			{
				state: 'CA',
				city: 'San Jose',
				county: 'Santa Clara County',
				path: 'ca/san-jose',
				population: '1000000',
			},
		],
		zipcode: [
			{ state: 'CT', zipcode: '06085', city: 'Unionville', path: 'ct/06085', population: '6000' },
		],
		neighborhood: [],
	};
	const packs = buildGeoPacks(data);
	const index = buildGeoIndex(Object.entries(packs).flatMap(([s, rows]) => unpackGeoRows(s, rows)));
	const withState = searchGeoItems(index, '06085 ca');
	assert.equal(group(withState, 'county')[0].name, 'Santa Clara County');
	assert.equal(group(withState, 'state')[0].name, 'California');
	assert.equal(group(withState, 'city')[0].name, 'San Jose');
	const alone = searchGeoItems(index, '06085');
	assert.equal(group(alone, 'zipcode')[0].name, '06085');
	assert.equal(group(alone, 'state')[0].name, 'Connecticut');
});
