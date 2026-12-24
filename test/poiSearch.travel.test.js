import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
	travelMatch,
	midpointOf,
	searchPoisByCategory,
	parsePoiQuery,
} from '../helpers/poiSearch.ts';

test('travel time → miles by mode', () => {
	assert.equal(travelMatch('within a 30 minute drive of Google')?.miles, 15);
	assert.equal(travelMatch('within 15 minutes of the airport')?.miles, 8);
	assert.equal(travelMatch('under 45 minutes by transit')?.miles, 14);
	assert.equal(travelMatch('within an hour of Austin')?.miles, 30);
	assert.equal(travelMatch('within 3 hours of LA')?.miles, 90);
	assert.equal(travelMatch('20 minute walk to school')?.miles, 1);
	assert.equal(travelMatch('3 bed 2 bath'), null);
});

test('midpoint of two places, radius a quarter of the way (≥ 3 mi)', () => {
	const m = midpointOf({ lat: 37.3382, lng: -121.8863 }, { lat: 37.7749, lng: -122.4194 });
	assert.ok(Math.abs(m.lat - 37.55655) < 1e-6 && Math.abs(m.lng + 122.15285) < 1e-6);
	assert.equal(m.miles, 10);
	assert.equal(midpointOf({ lat: 1, lng: 1 }, { lat: 1, lng: 1 }).miles, 3);
});

test('kinds of places in a radius, nearest first', () => {
	const row = (id, category, lat) => ({
		id,
		name: id,
		category,
		lat: String(lat),
		lng: '0',
		city: '',
		zip: '',
	});
	const rows = [
		row('far', 'hospital', 1),
		row('near', 'hospital', 0.01),
		row('mall', 'shopping_mall', 0),
	];
	assert.deepEqual(
		searchPoisByCategory(rows, ['hospital'], { lat: 0, lng: 0 }, 10).map((r) => r.id),
		['near'],
	);
});

test('POI words: "like <name>", "with <kinds>", "job at"', () => {
	assert.equal(parsePoiQuery('close to private schools like Harker').name, 'harker');
	assert.deepEqual(
		parsePoiQuery('neighborhood in San Jose with coffee shops and restaurants').categoryIds,
		['cafe', 'restaurant'],
	);
	assert.equal(parsePoiQuery('house with a pool'), null);
	assert.equal(parsePoiQuery('relocating for a job at Amazon in Seattle').name, 'amazon');
	assert.equal(parsePoiQuery('within a 30 minute drive of Google').radiusMiles, 15);
});
