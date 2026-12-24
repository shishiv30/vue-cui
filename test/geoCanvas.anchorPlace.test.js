/** A named workplace ("closer to lower office") searches near its site closest to the user. */
import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import { loadIndex, loadLookups, replayQuery } from '../server/geoCanvas/replay.ts';

let index;
let lookups;
before(async () => {
	index = await loadIndex();
	lookups = loadLookups(index);
});

const at = (city) => ({ ...lookups, searchUserGeo: async () => lookups.searchGeoByText(city) });

// Feedback 2026-12-21: "office" was read as a town, so the workplace never searched.
test('workplace: "lower office" is an anchor, never a town named Office', async () => {
	const q = 'I would like to see house for sale closer to lower office';
	const { now, source } = await replayQuery(q, index, at('austin tx'));
	assert.equal(source, 'anchor');
	assert.deepEqual(
		now.places.map((p) => p.path),
		['tx/austin'],
	);
	assert.ok(now.dims.includes('poi'));
});

test('workplace: user elsewhere → the nearest office', async () => {
	const { now } = await replayQuery('homes near lower office', index, at('columbus oh'));
	assert.deepEqual(
		now.places.map((p) => p.path),
		['oh/columbus'],
	);
});

// Feedback 2026-12-22: three reports from a user near Austin.
for (const [q, was] of [
	['I want to buy a house close to apple inc', 'Apple Sauce Inc. in Kentucky'],
	['I work at ebay, I want to buy a house closer to my office', 'the San Jose HQ'],
	['I want to buy a house closer to ea sport company', 'no office found'],
]) {
	test(`workplace near Austin (was ${was}): ${q}`, async () => {
		const { now, source } = await replayQuery(q, index, lookups, 'Austin TX');
		assert.equal(source, 'anchor');
		assert.deepEqual(
			now.places.map((p) => p.path),
			['tx/austin'],
		);
	});
}
