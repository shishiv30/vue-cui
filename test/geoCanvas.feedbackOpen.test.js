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

const out = () => ({ places: [], filters: {}, metrics: [], dims: [] });

test('open list: skips resolved, false reports and solved cases; unclear goes to a person', () => {
	const { open, unclear } = openReports({
		bad: [
			bad('a', 'open one'),
			bad('b', 'resolved one', { resolved: true }),
			bad('c', 'false one'),
			bad('d', 'Solved One '),
			bad('e', 'unclear one'),
			bad('f', 'failing case'),
		],
		replay: [
			{ id: 'a', status: 'changed', now: { places: [] } },
			{ id: 'd', status: 'changed', source: 'typed', now: out() },
			{ id: 'f', status: 'same', source: 'typed', now: out() },
		],
		reviewed: [
			{ id: 'c', verdict: 'false-report' },
			{ id: 'e', verdict: 'unclear', reason: 'ask' },
		],
		cases: [{ q: 'solved one' }, { q: 'failing case', dims: ['poi'] }],
	});
	assert.deepEqual(
		open.map((r) => r.id),
		['a', 'f'],
	);
	assert.deepEqual(open[1].caseProblems, ['dim poi missing']);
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

test('promote: a report is solved only when its case passes on replay', async () => {
	const { checkCases, solvedIds } = await import('../scripts/feedback-promote.mjs');
	const reviewed = [
		{ id: 'a', query: 'Fixed', approved: true },
		{ id: 'b', query: 'still broken', approved: true },
		{ id: 'c', query: 'not approved', approved: false },
	];
	const cases = ['fixed', 'still broken', 'not approved'].map((q) => ({ q, dims: ['poi'] }));
	const replayed = [];
	const { passing, failing } = await checkCases(reviewed, cases, async (q) => {
		replayed.push(q);
		return { source: 'typed', now: { ...out(), dims: q === 'fixed' ? ['poi'] : [] } };
	});
	assert.deepEqual(solvedIds(reviewed, passing), ['a']);
	assert.deepEqual(failing, [{ q: 'still broken', problems: ['dim poi missing'] }]);
	assert.deepEqual(replayed, ['fixed', 'still broken']);
});

test('open list: failing paraphrases join, passing ones do not', () => {
	const { open } = openReports({
		bad: [],
		replay: [],
		reviewed: [],
		cases: [],
		paraphrases: [
			{ q: 'p1', seed: 's', status: 'fail', expect: {}, problems: ['dim x missing'] },
			{ q: 'p2', seed: 's', status: 'pass', expect: {} },
		],
	});
	assert.deepEqual(
		open.map((r) => [r.query, r.source, r.reason]),
		[['p1', 'paraphrase', 'dim x missing']],
	);
});

test('resolved locks the note; promote copies the final note into the case', async () => {
	const { applyLabels } = await import('../helpers/geoCanvas/feedback.ts');
	const { promote } = await import('../scripts/feedback-promote.mjs');
	const rec = { id: 'a', ts: '2026-12-21T00:00:00Z', rating: 'bad', input: { query: 'q' } };
	const [r] = applyLabels(
		[rec],
		[
			{ id: 'a', note: 'why it was wrong', ts: '2026-12-21T01:00:00Z', by: 'admin' },
			{ id: 'a', resolved: true, ts: '2026-12-21T02:00:00Z', by: 'admin' },
			{ id: 'a', note: 'late edit', ts: '2026-12-21T03:00:00Z', by: 'admin' },
		],
	);
	assert.equal(r.labelNote, 'why it was wrong');
	assert.equal(r.resolved, true);
	const expected = { places: [], filters: {}, metrics: [], dims: [] };
	const { cases } = promote(
		[],
		[{ id: 'a', query: 'q', approved: true, expected }],
		[],
		new Map([['a', r.labelNote]]),
	);
	assert.equal(cases[0].note, 'why it was wrong');
});

test('mark fixed: refused while it still does not search or gives the reported output', async () => {
	const { notFixedReason } = await import('../helpers/geoCanvas/feedback.ts');
	const out = (path) => ({
		places: path ? [{ path, live: true, stance: null, span: [0, 1] }] : [],
		filters: {},
		metrics: [],
		dims: [],
	});
	assert.equal(notFixedReason(null, out(null), 'none'), 'still no search');
	assert.equal(
		notFixedReason(out('oh/office'), out('oh/office'), 'typed'),
		'same output as reported',
	);
	assert.equal(notFixedReason(null, out('tx/austin'), 'anchor'), null);
	// A workplace report: equal output blocks only when the user's city is known.
	const same = [out('ca/san-jose'), out('ca/san-jose'), 'anchor'];
	assert.equal(notFixedReason(...same), null);
	assert.equal(notFixedReason(...same, 'Austin TX'), 'same output as reported');
	assert.equal(notFixedReason(out('oh/office'), out('tx/austin'), 'anchor'), null);
});
