import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import { initialGeoData, getGeoData } from '../data/index.js';
import { buildGeoPacks, unpackGeoRows, buildGeoIndex } from '../helpers/geoQuery.ts';
import { extractQuery } from '../helpers/geoCanvas/extract.ts';

import CASES from './fixtures/geoVocabCases.js';
import { mergeFilter } from '../helpers/filter.ts';

let index;
before(async () => {
	await initialGeoData();
	const packs = buildGeoPacks(getGeoData());
	index = buildGeoIndex(
		Object.entries(packs).flatMap(([state, rows]) => unpackGeoRows(state, rows)),
	);
});

for (const c of CASES) {
	test(`r${c.round}: ${c.q}`, () => {
		const all = extractQuery(c.q, null, index).chips;
		const live = all.filter((x) => !x.supersededBy);
		const got = live
			.map((x) => `${x.kind}:${x.metric?.key || x.dimension?.value || x.geo?.path}`)
			.join(' | ');
		if (c.filter) {
			// sort rides on some intents; test/geoCanvas.sort.test.js covers it
			const { sort, order, ...filter } = mergeFilter(
				{},
				...live.map((x) => x.dimension?.filter || {}),
			);
			assert.deepEqual(filter, c.filter, got);
		}
		for (const key of c.metrics || []) {
			assert.ok(
				live.some((x) => x.metric?.key === key),
				`metric ${key} missing: ${got}`,
			);
		}
		for (const value of c.dims || []) {
			assert.ok(
				live.some((x) => x.dimension?.value === value),
				`dim ${value} missing: ${got}`,
			);
		}
		if (c.places) {
			const paths = live
				.filter((x) => x.kind === 'place')
				.map((x) => x.geo.path)
				.sort();
			assert.deepEqual(paths, [...c.places].sort(), got);
		}
		for (const why of c.why || []) {
			assert.ok(
				all.some((x) => x.why === why),
				`why ${why} missing: ${all.map((x) => x.why).join()}`,
			);
		}
		for (const [path, stance] of Object.entries(c.stances || {})) {
			const chip = all.find((x) => x.geo?.path === path);
			assert.equal(chip?.stance, stance, `${path} stance: ${got}`);
		}
	});
}
