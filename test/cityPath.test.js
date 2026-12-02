import { test } from 'node:test';
import assert from 'node:assert/strict';
import { getCityPath } from '../helpers/geo.js';
import { initialGeoData, getGeoData } from '../data/index.js';

test('getCityPath keeps a trailing "City" in the name', () => {
	assert.equal(getCityPath('Culver City', 'CA'), 'ca/culver-city');
	assert.equal(getCityPath('Salt Lake City', 'UT'), 'ut/salt-lake-city');
	assert.equal(getCityPath('Austin', 'TX'), 'tx/austin');
});

test('local city data paths match getCityPath', async () => {
	await initialGeoData();
	const data = getGeoData();
	const paths = new Set(data.city.map((c) => c.path));
	for (const p of ['ca/culver-city', 'tx/austin', 'ut/salt-lake-city']) {
		assert.ok(paths.has(p), p);
	}
});
