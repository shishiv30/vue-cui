import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { initialGeoData, getGeoData } from '../data/index.js';
import { buildGeoPacks, unpackGeoRows, buildGeoIndex } from '../helpers/geoQuery.ts';
import { extractQuery } from '../helpers/geoCanvas/extract.ts';

// Promoted feedback cases (scripts/feedback-promote.mjs → test/fixtures/geo-canvas-feedback.cases.json).
// Same assertions as geoCanvas.vocab.cases.test.js. An empty or missing fixture passes.
const FILE = 'test/fixtures/geo-canvas-feedback.cases.json';
const CASES = existsSync(FILE) ? JSON.parse(readFileSync(FILE, 'utf8')) : [];

let index;
before(async () => {
	await initialGeoData();
	const packs = buildGeoPacks(getGeoData());
	index = buildGeoIndex(
		Object.entries(packs).flatMap(([state, rows]) => unpackGeoRows(state, rows)),
	);
});

test('feedback cases fixture is a list', () => {
	assert.ok(Array.isArray(CASES));
});

for (const c of CASES) {
	test(`feedback case (${c.source}): ${c.q}`, () => {
		const all = extractQuery(c.q, null, index).chips;
		const live = all.filter((x) => !x.supersededBy);
		const got = live
			.map((x) => `${x.kind}:${x.metric?.key || x.dimension?.type || x.geo?.path}`)
			.join(' | ');
		const filter = Object.assign({}, ...live.map((x) => x.dimension?.filter || {}));
		assert.deepEqual(filter, c.filter || {}, got);
		for (const key of c.metrics || []) {
			assert.ok(
				live.some((x) => x.metric?.key === key),
				`metric ${key} missing: ${got}`,
			);
		}
		for (const type of c.dims || []) {
			assert.ok(
				live.some((x) => x.dimension?.type === type),
				`dim ${type} missing: ${got}`,
			);
		}
		const paths = live
			.filter((x) => x.kind === 'place')
			.map((x) => x.geo.path)
			.sort();
		assert.deepEqual(paths, [...(c.places || [])].sort(), got);
		for (const [path, stance] of Object.entries(c.stances || {})) {
			const chip = all.find((x) => x.geo?.path === path);
			assert.equal(chip?.stance, stance, `${path} stance: ${got}`);
		}
	});
}
