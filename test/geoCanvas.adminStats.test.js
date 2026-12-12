import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { badFirstWords, bucketRatings, kpis, chipsSummary } from '../helpers/geoCanvas/adminStats';

const rec = (id, ts, rating, query = 'homes in austin', extra = {}) => ({
	id,
	ts,
	rating,
	input: { query },
	output: {
		places: [{ path: 'tx/austin', live: true }],
		filters: { beds: 3 },
		metrics: [],
		dims: [],
	},
	...extra,
});

describe('adminStats', () => {
	const now = Date.parse('2026-12-11T10:05:00Z');
	test('buckets ratings by 10 minutes', () => {
		const b = bucketRatings(
			[rec('a', '2026-12-11T10:01:00Z', 'good'), rec('b', '2026-12-11T09:55:00Z', 'bad')],
			now,
			3,
		);
		assert.equal(b.good.at(-1), 1);
		assert.equal(b.bad.at(-2), 1);
	});
	test('counts kpis and false reports', () => {
		const k = kpis([
			rec('a', 't', 'good'),
			rec('b', 't', 'bad'),
			rec('c', 't', 'good', 'x', { labeledBy: 'admin' }),
		]);
		assert.deepEqual(k, { total: 3, good: 2, bad: 1, flipped: 1, falseRate: 50 });
	});
	test('ranks first words of bad queries', () => {
		const w = badFirstWords([rec('a', 't', 'bad', 'cheap x'), rec('b', 't', 'bad', 'cheap y')]);
		assert.deepEqual(w[0], ['cheap', 2]);
	});
	test('summarizes chips', () => {
		assert.equal(chipsSummary(rec('a', 't', 'bad')), 'tx/austin · beds');
	});
});
