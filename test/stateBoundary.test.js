import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { buildStateIndex, searchIndexedStateByPoint } from '../helpers/stateBoundary.ts';

// Google polyline encoder (precision 5), enough to build fixtures.
function encode(points) {
	let prevLat = 0;
	let prevLng = 0;
	const chunk = (n) => {
		let v = n < 0 ? ~(n << 1) : n << 1;
		let out = '';
		while (v >= 32) {
			out += String.fromCharCode((32 | (v & 31)) + 63);
			v >>= 5;
		}
		return out + String.fromCharCode(v + 63);
	};
	return points
		.map(([lat, lng]) => {
			const la = Math.round(lat * 1e5);
			const ln = Math.round(lng * 1e5);
			const out = chunk(la - prevLat) + chunk(ln - prevLng);
			prevLat = la;
			prevLng = ln;
			return out;
		})
		.join('');
}

const square = (lat, lng, size) =>
	encode([
		[lat, lng],
		[lat, lng + size],
		[lat + size, lng + size],
		[lat + size, lng],
	]);
const info = (state, name) => ({
	state,
	name,
	path: state.toLowerCase(),
	lat: 0,
	lng: 0,
	population: 1,
});

describe('searchIndexedStateByPoint', () => {
	const index = buildStateIndex([
		{ ...info('AA', 'Alpha'), rings: [square(10, 10, 10)] },
		{ ...info('BB', 'Beta'), rings: [square(10, 30, 10), square(30, 30, 5)] },
	]);
	test('point inside a state', () => {
		assert.equal(searchIndexedStateByPoint(index, 15, 15)?.state, 'AA');
		assert.equal(searchIndexedStateByPoint(index, 15, 35)?.state, 'BB');
	});
	test('any ring of a multi-ring state', () => {
		assert.equal(searchIndexedStateByPoint(index, 32, 32)?.name, 'Beta');
	});
	test('outside every state', () => {
		assert.equal(searchIndexedStateByPoint(index, 25, 25), null);
		assert.equal(searchIndexedStateByPoint(index, 0, 0), null);
	});
	test('bad input', () => {
		assert.equal(searchIndexedStateByPoint(index, NaN, 15), null);
		assert.equal(searchIndexedStateByPoint([], 15, 15), null);
	});
});
