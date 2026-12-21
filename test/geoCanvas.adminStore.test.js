/** Admin feedback store: day switch at UTC midnight and hello catch-up (no record dropped). */
import { beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { createPinia, setActivePinia } from 'pinia';
import { useAdminFeedbackStore } from '../client/src/store.ts';
import { listDays } from '../server/geoCanvas/feedbackStore.ts';

const rec = (id, ts) => ({ id, ts, rating: 'bad', input: { query: id } });
const ids = (s) => s.records.map((r) => r.id);
let store;
beforeEach(() => {
	setActivePinia(createPinia());
	store = useAdminFeedbackStore();
	store.setRecords([rec('a', '2026-12-20T05:00:00Z')], '2026-12-20', ['2026-12-20']);
});

test('record of a new day: newest-day view follows it', () => {
	store.onMessage({ type: 'record', data: rec('b', '2026-12-21T04:00:00Z') });
	assert.equal(store.day, '2026-12-21');
	assert.deepEqual(store.days, ['2026-12-21', '2026-12-20']);
	assert.deepEqual(ids(store), ['b']);
});

test('record of a new day: older-day view stays, day is listed', () => {
	store.setRecords([rec('a', '2026-12-19T05:00:00Z')], '2026-12-19', ['2026-12-20', '2026-12-19']);
	store.onMessage({ type: 'record', data: rec('b', '2026-12-21T04:00:00Z') });
	assert.equal(store.day, '2026-12-19');
	assert.deepEqual(store.days, ['2026-12-21', '2026-12-20', '2026-12-19']);
	assert.deepEqual(ids(store), ['a']);
});

test('record of the same day is added on top, once', () => {
	const b = rec('b', '2026-12-20T06:00:00Z');
	store.onMessage({ type: 'record', data: b });
	store.onMessage({ type: 'record', data: b });
	assert.deepEqual(ids(store), ['b', 'a']);
});

test('hello of the same day replaces the list', () => {
	const records = [rec('b', '2026-12-20T06:00:00Z'), rec('a', '2026-12-20T05:00:00Z')];
	store.onMessage({ type: 'hello', data: { stats: {}, records } });
	assert.deepEqual(ids(store), ['b', 'a']);
});

test('hello of a newer day (vote between REST load and socket): follows it', () => {
	const records = [rec('c', '2026-12-21T04:10:00Z'), rec('b', '2026-12-21T04:00:00Z')];
	store.onMessage({ type: 'hello', data: { stats: {}, records } });
	assert.equal(store.day, '2026-12-21');
	assert.deepEqual(ids(store), ['c', 'b']);
});

test('listDays includes days only in the buffer', async () => {
	const buffer = { queue: [rec('x', '2026-12-21T04:00:00Z')] };
	const days = await listDays('/nonexistent-feedback-dir', buffer);
	assert.deepEqual(days, ['2026-12-21']);
});
