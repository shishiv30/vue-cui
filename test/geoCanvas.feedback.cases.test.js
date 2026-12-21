import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { loadIndex, loadLookups, replayQuery } from '../scripts/feedback-replay.mjs';

// Promoted feedback cases (scripts/feedback-promote.mjs → test/fixtures/geo-canvas-feedback.cases.json).
// Same assertions as geoCanvas.vocab.cases.test.js. An empty or missing fixture passes.
const FILE = 'test/fixtures/geo-canvas-feedback.cases.json';
const CASES = existsSync(FILE) ? JSON.parse(readFileSync(FILE, 'utf8')) : [];

// Same path as the canvas and scripts/feedback-replay.mjs: the parser plus the runtime place
// (school, POI, anchor), so cases from the review compare like for like.
let index;
let lookups;
before(async () => {
	index = await loadIndex();
	lookups = loadLookups(index);
});

test('feedback cases fixture is a list', () => {
	assert.ok(Array.isArray(CASES));
});

for (const c of CASES) {
	test(`feedback case (${c.source}): ${c.q}`, async () => {
		const { now, source } = await replayQuery(c.q, index, lookups);
		const got = JSON.stringify(now);
		assert.deepEqual(now.filters, c.filter || {}, got);
		for (const key of c.metrics || [])
			assert.ok(now.metrics.includes(key), `metric ${key}: ${got}`);
		for (const type of c.dims || []) assert.ok(now.dims.includes(type), `dim ${type}: ${got}`);
		// An anchor place ("my workplace") follows the user's location, which records do not keep.
		if (source === 'anchor') return;
		const live = now.places.filter((p) => p.live);
		assert.deepEqual(live.map((p) => p.path).sort(), [...(c.places || [])].sort(), got);
		// Only "exclude" changes the search; "prefer" is display only.
		for (const [path, stance] of Object.entries(c.stances || {})) {
			if (stance !== 'exclude') continue;
			const p = now.places.find((x) => x.path === path);
			assert.equal(p?.stance, stance, `${path} stance: ${got}`);
		}
	});
}
