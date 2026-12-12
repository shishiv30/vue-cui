import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import { initialGeoData, getGeoData } from '../data/index.js';
import { buildGeoPacks, unpackGeoRows, buildGeoIndex, nearestGeo } from '../helpers/geoQuery.ts';

let index;
before(async () => {
	await initialGeoData();
	const packs = buildGeoPacks(getGeoData());
	index = buildGeoIndex(Object.entries(packs).flatMap(([st, rows]) => unpackGeoRows(st, rows)));
});

const cases = [
	{ at: [30.2672, -97.7431], city: 'tx/austin' },
	{ at: [40.758, -73.9855], state: 'NY' },
	{ at: [37.7749, -122.4194], city: 'ca/san-francisco' },
	{ at: [47.6062, -122.3321], city: 'wa/seattle' },
];

for (const c of cases) {
	test(`nearestGeo ${c.at}`, () => {
		const got = nearestGeo(index, c.at[0], c.at[1]);
		assert.ok(got.city, 'a city');
		assert.ok(got.state, 'a state');
		if (c.city) assert.equal(got.city.path, c.city);
		if (c.state) assert.equal(got.state, c.state);
		if (got.zipcode) assert.equal(got.zipcode.state, got.state);
	});
}

test('nearestGeo: off the map is null', () => {
	assert.equal(nearestGeo(index, 0, 0), null);
	assert.equal(nearestGeo(index, Number.NaN, 1), null);
});
