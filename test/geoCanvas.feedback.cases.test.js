import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { loadIndex, loadLookups, replayQuery } from '../server/geoCanvas/replay.ts';
import { compare } from '../scripts/paraphrase-check.mjs';

// Promoted feedback cases (scripts/feedback-promote.mjs → test/fixtures/geo-canvas-feedback.cases.json).
// Same path as the canvas: the parser plus the runtime place (school, POI, anchor).
// An empty or missing fixture passes.
const FILE = 'test/fixtures/geo-canvas-feedback.cases.json';
const CASES = existsSync(FILE) ? JSON.parse(readFileSync(FILE, 'utf8')) : [];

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
		const problems = compare(c, now, source);
		assert.deepEqual(problems, [], JSON.stringify(now));
	});
}
