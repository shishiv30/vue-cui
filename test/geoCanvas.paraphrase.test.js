import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import { loadIndex, loadLookups, replayQuery } from '../server/geoCanvas/replay.ts';
import { compare, readRows } from '../scripts/paraphrase-check.mjs';

// AI rephrasings of real reports (npm run paraphrase:check). Passing rows never regress;
// failing rows are todo: they wait in `npm run feedback:open` for the fix loop.
const ROWS = readRows().filter((r) => r.status === 'pass' || r.status === 'fail');

let index;
let lookups;
before(async () => {
	index = await loadIndex();
	lookups = loadLookups(index);
});

test('compare: same filters, dims present, live places', () => {
	const now = {
		filters: { bed: { min: 3 } },
		dims: ['range', 'poi'],
		metrics: [],
		places: [{ path: 'tx/austin', live: true }],
	};
	assert.deepEqual(
		compare({ filter: { bed: { min: 3 } }, dims: ['poi'], places: ['tx/austin'] }, now),
		[],
	);
	assert.equal(compare({ filter: {}, places: ['tx/austin'] }, now).length, 1);
	assert.equal(compare({ filter: { bed: { min: 3 } }, places: ['tx/dallas'] }, now).length, 1);
	assert.deepEqual(
		compare({ filter: { bed: { min: 3 } }, places: ['tx/dallas'] }, now, 'anchor'),
		[],
	);
});

for (const r of ROWS) {
	test(`paraphrase: ${r.q}`, { todo: r.status === 'fail' }, async () => {
		const { now, source } = await replayQuery(r.q, index, lookups);
		assert.deepEqual(compare(r.expect, now, source), [], JSON.stringify(now));
	});
}
