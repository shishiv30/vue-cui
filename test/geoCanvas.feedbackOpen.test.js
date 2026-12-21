import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openReports } from '../scripts/feedback-open.mjs';

const bad = (id, query, extra = {}) => ({
	id,
	input: { query },
	badVotes: 1,
	output: {},
	...extra,
});

test('open list: skips resolved, false reports and solved cases; unclear goes to a person', () => {
	const { open, unclear } = openReports({
		bad: [
			bad('a', 'open one'),
			bad('b', 'resolved one', { resolved: true }),
			bad('c', 'false one'),
			bad('d', 'Solved One '),
			bad('e', 'unclear one'),
		],
		replay: [{ id: 'a', status: 'changed', now: { places: [] } }],
		reviewed: [
			{ id: 'c', verdict: 'false-report' },
			{ id: 'e', verdict: 'unclear', reason: 'ask' },
		],
		cases: [{ q: 'solved one' }],
	});
	assert.deepEqual(
		open.map((r) => r.id),
		['a'],
	);
	assert.equal(open[0].verdict, 'unreviewed');
	assert.equal(open[0].changed, true);
	assert.deepEqual(
		unclear.map((r) => r.id),
		['e'],
	);
});

test('solved ids: approved reviews whose query is now a case', async () => {
	const { solvedIds } = await import('../scripts/feedback-promote.mjs');
	const reviewed = [
		{ id: 'a', query: 'Fixed One', approved: true },
		{ id: 'b', query: 'not a case', approved: true },
		{ id: 'c', query: 'fixed one', approved: false },
	];
	assert.deepEqual(solvedIds(reviewed, [{ q: 'fixed one' }]), ['a']);
});
