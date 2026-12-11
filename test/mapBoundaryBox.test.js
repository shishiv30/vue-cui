import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { boundaryBox, pointInBounds } from '../client/src/components/mapModel.ts';

const RING = [
	{ lat: 30.2, lng: -97.8 },
	{ lat: 30.4, lng: -97.7 },
	{ lat: 30.3, lng: -97.6 },
];

describe('boundaryBox', () => {
	test('min/max over all rings', () => {
		assert.deepEqual(boundaryBox([RING, [{ lat: 30.5, lng: -97.9 }]]), {
			minLat: 30.2,
			maxLat: 30.5,
			minLng: -97.9,
			maxLng: -97.6,
		});
	});

	test('no points → null', () => {
		assert.equal(boundaryBox([]), null);
		assert.equal(boundaryBox([[]]), null);
	});
});

describe('pointInBounds', () => {
	const box = boundaryBox([RING]);
	test('inside', () => {
		assert.equal(pointInBounds({ lat: 30.3, lng: -97.7 }, box), true);
	});
	test('outside', () => {
		assert.equal(pointInBounds({ lat: 30.6, lng: -97.7 }, box), false);
		assert.equal(pointInBounds({ lat: 30.3, lng: -98 }, box), false);
	});
	test('edge is outside (strict)', () => {
		assert.equal(pointInBounds({ lat: 30.2, lng: -97.7 }, box), false);
		assert.equal(pointInBounds({ lat: 30.3, lng: -97.6 }, box), false);
	});
});
