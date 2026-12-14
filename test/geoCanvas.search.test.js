import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import { initialGeoData, getGeoData } from '../data/index.js';
import { buildGeoPacks, unpackGeoRows, buildGeoIndex } from '../helpers/geoQuery.ts';
import { extractQuery } from '../helpers/geoCanvas/extract.ts';
import patterns from './fixtures/geoCanvasSearchPatterns.js';

let index;
before(async () => {
	await initialGeoData();
	const packs = buildGeoPacks(getGeoData());
	index = buildGeoIndex(
		Object.entries(packs).flatMap(([state, rows]) => unpackGeoRows(state, rows)),
	);
});

for (const row of patterns) {
	test(`search pattern: ${row.q}`, () => {
		const live = extractQuery(row.q, null, index).chips.filter((c) => !c.supersededBy);
		const places = live
			.filter((c) => c.kind === 'place')
			.map((c) => c.geo.path)
			.sort();
		// sort rides on some intents; test/geoCanvas.sort.test.js covers it
		const { sortColumn, sortOrder, ...filter } = Object.assign(
			{},
			...live.filter((c) => c.dimension?.filter).map((c) => c.dimension.filter),
		);
		const intents = live
			.filter((c) => c.dimension?.type === 'intent')
			.map((c) => c.dimension.value)
			.sort();
		assert.deepEqual(
			{ places, filter, intents },
			{ places: row.places, filter: row.filter, intents: row.intents },
		);
	});
}
