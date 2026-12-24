import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parsePoiQuery } from '../helpers/poiSearch.ts';
import cases from './fixtures/poiSearchCases.js';

for (const c of cases) {
	test(`poi: ${c.q}`, () => {
		const got = parsePoiQuery(c.q);
		if (c.poi === null) return assert.equal(got, null);
		assert.ok(got, 'expected a POI query');
		assert.equal(got.kind, c.poi.kind);
		assert.equal(got.radiusMiles, c.poi.radiusMiles);
		if (c.poi.name) assert.equal(got.name, c.poi.name);
		if (c.poi.categoryIds)
			assert.deepEqual([...got.categoryIds].sort(), [...c.poi.categoryIds].sort());
	});
}

import { placeCases } from './fixtures/poiSearchCases.js';
import { searchPoisByName } from '../helpers/poiSearch.ts';

for (const c of placeCases) {
	test(`poi with places: ${c.q}`, () => {
		const got = parsePoiQuery(c.q, c.places);
		if (c.poi === null) return assert.equal(got, null);
		assert.equal(got?.name, c.name);
	});
}

test('searchPoisByName: exact name first, then nearest', () => {
	const rows = [
		{
			id: '1',
			name: 'Google Cloud Partner LLC',
			category: 'x',
			lat: '37.4',
			lng: '-122.08',
			city: '',
			zip: '',
		},
		{ id: '2', name: 'Google', category: 'x', lat: '37.42', lng: '-122.08', city: '', zip: '' },
		{ id: '3', name: 'Google', category: 'x', lat: '40.7', lng: '-74', city: '', zip: '' },
		{ id: '4', name: 'Googly Toys', category: 'x', lat: '37.4', lng: '-122.08', city: '', zip: '' },
	];
	assert.deepEqual(
		searchPoisByName(rows, 'google', { lat: 37.39, lng: -122.08, km: 5000 }).map((r) => r.id),
		['2', '3', '1'],
	);
	assert.deepEqual(
		searchPoisByName(rows, 'google', { lat: 37.39, lng: -122.08 }).map((r) => r.id),
		['2', '1'],
	);
});

test('searchPoisByName: no name keeps the nearest rows', () => {
	const rows = [
		{ id: 'far', name: 'Gym', category: 'gym', lat: '30.5', lng: '-97.7', city: '', zip: '' },
		{ id: 'near', name: 'Gym B', category: 'gym', lat: '30.27', lng: '-97.74', city: '', zip: '' },
	];
	assert.deepEqual(
		searchPoisByName(rows, '', { lat: 30.27, lng: -97.74 }).map((r) => r.id),
		['near', 'far'],
	);
});
