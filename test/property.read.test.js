/** How the server reads a search path: the page loader and the JSON API shapes. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import property from '../server/controllers/property.ts';

const read = (geoPath, query = {}) => {
	const req = { query: { ...query, geoPath }, ip: '8.8.8.8' };
	const { geo, status } = property.beforeGet(req, req.query);
	return { geo: geo ?? null, status };
};

test('a place with its path status', () => {
	assert.deepEqual(read('/tx/austin/sold/'), {
		geo: { state: 'TX', city: 'austin', type: 'city' },
		status: 'sold',
	});
});

test('a box search and an item path have no place', () => {
	const box = { ne: '30.3,-97.6', sw: '30.2,-97.8', zoom: '13' };
	assert.deepEqual(read('search/rentals', box), { geo: null, status: 'rental' });
	assert.deepEqual(read('detail_X/search/sold'), { geo: null, status: 'sold' });
});

test('not a search link: read loosely, as before', () => {
	const geo = { state: 'TX', city: 'austin', type: 'city' };
	assert.deepEqual(read('tx/austin/foo'), { geo, status: '' });
	assert.deepEqual(read('tx/austin/foo/sold'), { geo, status: 'sold' });
	for (const path of ['austin-tx', 'sold']) {
		assert.deepEqual(read(path), { geo: null, status: '' }, path);
	}
});
