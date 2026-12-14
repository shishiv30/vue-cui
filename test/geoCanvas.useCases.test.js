import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import { initialGeoData, getGeoData } from '../data/index.js';
import { buildGeoPacks, unpackGeoRows, buildGeoIndex } from '../helpers/geoQuery.ts';
import { extractQuery } from '../helpers/geoCanvas/extract.ts';
import cases from './fixtures/useCases200.js';

let index;
before(async () => {
	await initialGeoData();
	const packs = buildGeoPacks(getGeoData());
	index = buildGeoIndex(
		Object.entries(packs).flatMap(([state, rows]) => unpackGeoRows(state, rows)),
	);
});

for (const [n, q, places, labels] of cases) {
	test(`use case ${n}: ${q}`, () => {
		const live = extractQuery(q, null, index).chips.filter((c) => !c.supersededBy);
		assert.deepEqual(
			live.filter((c) => c.kind === 'place').map((c) => c.geo.path),
			places,
		);
		assert.deepEqual(
			live.filter((c) => c.kind !== 'place').map((c) => c.label),
			labels,
		);
	});
}

// Any unit count is a multi-family building, not a fixed word list.
for (const q of [
	'4-plex',
	'6-plex',
	'8unit building',
	'12 units',
	'2 unit',
	'duplex',
	'sixplex',
	'tenplexes',
])
	test(`multi family: ${q}`, () => {
		const live = extractQuery(q, null, index).chips.filter((c) => !c.supersededBy);
		assert.ok(
			live.some((c) => c.dimension?.value === 'multi_family'),
			live.map((c) => c.label).join(),
		);
	});

test('a room count is not a unit count', () => {
	const live = extractQuery('3 bed 2 bath in austin', null, index).chips;
	assert.ok(!live.some((c) => c.dimension?.value === 'multi_family'));
});

// Every nickname and region in data/comps/geoAliases.js resolves to its own target.
test('every geo alias resolves to its target', async () => {
	const { GEO_ALIASES } = await import('../data/comps/geoAliases.js');
	const wrong = Object.entries(GEO_ALIASES).filter(([alias, path]) => {
		const places = extractQuery(`homes in ${alias}`, null, index).chips.filter(
			(c) => c.kind === 'place' && !c.supersededBy,
		);
		return places.length !== 1 || places[0].geo.path !== path;
	});
	assert.deepEqual(wrong, []);
});

test('broad areas are no place ("norcal" is not Normal, IL)', () => {
	for (const q of ['homes in norcal', 'homes in socal'])
		assert.ok(!extractQuery(q, null, index).chips.some((c) => c.kind === 'place'), q);
});
