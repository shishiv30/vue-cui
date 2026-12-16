import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pickRanger, rangerActive } from '../client/src/components/rangerModel.ts';

test('first click: n to the end (max+)', () => {
	assert.deepEqual(pickRanger(null, 2, 5), { pair: ['2', ''], last: 2 });
});

test('next click: range between the previous click and the new one', () => {
	assert.deepEqual(pickRanger(2, 4, 5).pair, ['2', '4']);
	assert.deepEqual(pickRanger(2, 1, 5).pair, ['1', '2']);
	assert.deepEqual(pickRanger(4, 5, 5).pair, ['4', '']);
});

test('same number twice: only that number', () => {
	assert.deepEqual(pickRanger(2, 2, 5).pair, ['2', '2']);
	assert.deepEqual(pickRanger(5, 5, 5).pair, ['5', '']);
});

test('active buttons follow the pair; Any highlights no number', () => {
	const on = (pair) => [1, 2, 3, 4, 5].filter((n) => rangerActive(pair, n, 5));
	assert.deepEqual(on(['2', '']), [2, 3, 4, 5]);
	assert.deepEqual(on(['2', '4']), [2, 3, 4]);
	assert.deepEqual(on(['', '3']), [1, 2, 3]);
	assert.deepEqual(on(['', '']), []);
});
