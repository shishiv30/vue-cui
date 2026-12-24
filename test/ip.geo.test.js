import assert from 'node:assert/strict';
import test from 'node:test';
import {
	searchNearestCityByPoint,
	searchCityByIpInfo,
	searchIpInfoByIp,
	normalizeClientIp,
	searchUnknownCityPointByIpInfo,
} from '../helpers/ip.js';
import { buildGeoIndex, buildGeoPacks, unpackGeoRows } from '../helpers/geoQuery.js';
import { initialGeoData } from '../data/index.js';

const cities = [
	{ city: 'Austin', state: 'TX', lat: 30.2672, lng: -97.7431, path: 'tx/austin' },
	{ city: 'Dallas', state: 'TX', lat: 32.7767, lng: -96.797, path: 'tx/dallas' },
	{ city: 'San Francisco', state: 'CA', lat: 37.7749, lng: -122.4194, path: 'ca/san-francisco' },
];

const record = (item) => ({ ...item, type: 'city', county: 'X', population: 1 });
const index = buildGeoIndex(
	Object.entries(
		buildGeoPacks({
			state: [],
			county: [],
			zipcode: [],
			neighborhood: [],
			city: cities.map(record),
		}),
	).flatMap(([state, rows]) => unpackGeoRows(state, rows)),
);

test('searchUnknownCityPointByIpInfo: only for a city name we do not have', async () => {
	await initialGeoData();
	const info = { region: 'TX', ll: [30.3, -97.7] };
	assert.equal(searchUnknownCityPointByIpInfo({ ...info, city: 'Austin' }), null);
	assert.equal(searchUnknownCityPointByIpInfo({ ...info, city: '' }), null);
	assert.deepEqual(searchUnknownCityPointByIpInfo({ ...info, city: 'Nowhereville' }), {
		lat: 30.3,
		lng: -97.7,
	});
});

test('normalizeClientIp strips ipv4-mapped prefix', () => {
	assert.equal(normalizeClientIp('::ffff:8.8.8.8'), '8.8.8.8');
});

test('searchNearestCityByPoint picks the closer city when within range', () => {
	const geo = searchNearestCityByPoint(30.3, -97.7, index);
	assert.equal(geo.city, 'Austin');
	assert.equal(geo.state, 'TX');
	assert.equal(geo.type, 'city');
});

test('searchNearestCityByPoint returns null when nothing is nearby', () => {
	assert.equal(searchNearestCityByPoint(0, 0, index), null);
});

test('searchCityByIpInfo falls back to latlng when lookup has no city', () => {
	const geo = searchCityByIpInfo(searchIpInfoByIp('8.8.8.8'), index);
	assert.ok(geo);
	assert.equal(typeof geo.lat, 'number');
	assert.equal(typeof geo.lng, 'number');
});
