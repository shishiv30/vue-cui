import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { scrubPii, validateFeedback, toFeedbackOutput } from '../helpers/geoCanvas/feedback.ts';
import { extractQuery } from '../helpers/geoCanvas/extract.ts';
import { initialGeoData, getGeoData } from '../data/index.js';
import { buildGeoPacks, unpackGeoRows, buildGeoIndex } from '../helpers/geoQuery.ts';
import { toCases } from '../scripts/feedback-to-cases.mjs';
import { parseReply } from '../scripts/feedback-review.mjs';
import { loadLookups, replayQuery } from '../server/geoCanvas/replay.ts';

const output = {
	places: [{ path: 'tx/austin', live: true, stance: null, span: [9, 15] }],
	filters: {},
	metrics: [],
	dims: [],
};
const body = (over = {}) => ({
	rating: 'good',
	input: { raw: 'homes in austin', lang: 'auto', query: 'homes in austin', tagged: true },
	output,
	page: { ua: 'mobile' },
	...over,
});
const id = () => 'id-1';

let index;
before(async () => {
	await initialGeoData();
	index = buildGeoIndex(
		Object.entries(buildGeoPacks(getGeoData())).flatMap(([s, r]) => unpackGeoRows(s, r)),
	);
});

test('scrubPii removes email, phone and street address', () => {
	const s = scrubPii('mail me a@b.co or 415-555-1234, I live at 123 Main St in austin');
	assert.ok(!/a@b\.co|555|123 Main/.test(s), s);
	assert.match(s, /austin/);
	assert.equal(scrubPii('2bed 2bath under 600k in 94107'), '2bed 2bath under 600k in 94107');
});

test('validateFeedback keeps a good record and drops unknown fields', () => {
	const r = validateFeedback({ ...body(), userId: 'x', ip: '1.2.3.4' }, 'v1', id);
	assert.equal(r.rating, 'good');
	assert.equal(r.id, 'id-1');
	assert.equal(r.engine.extract, 'v1');
	assert.equal(r.page.ua, 'mobile');
	assert.ok(!('userId' in r) && !('ip' in r));
	assert.ok(r.ts);
});

test('validateFeedback keeps the city in `near`, never a point or an address', () => {
	const near = (v) =>
		validateFeedback(body({ input: { ...body().input, near: v } }), 'v1', id).input.near;
	assert.equal(near('Brushy Creek TX'), 'Brushy Creek TX');
	for (const bad of ['30.45,-97.75', '7700 W Parmer Ln TX', 'x'.repeat(90), 5, undefined])
		assert.equal(near(bad), undefined);
});

test('validateFeedback scrubs raw and query', () => {
	const r = validateFeedback(
		body({ input: { raw: 'call 415 555 1234', query: 'call 415 555 1234', lang: 'zh' } }),
		'v1',
		id,
	);
	assert.equal(r.input.raw, 'call <pii>');
	assert.equal(r.input.tagged, false);
});

test('validateFeedback keeps searched: old records true, stuck input false', () => {
	assert.equal(validateFeedback(body(), 'v1', id).input.searched, true);
	const stuck = validateFeedback(
		body({
			input: { raw: 'homes near', query: '', lang: 'auto', tagged: false, searched: false },
			output: { places: [], filters: {}, metrics: [], dims: [] },
		}),
		'v1',
		id,
	);
	assert.equal(stuck.input.searched, false);
});

test('validateFeedback: no search ran → output null; a search needs an output', () => {
	const input = { raw: 'homes near', query: '', lang: 'auto', tagged: false, searched: false };
	assert.equal(validateFeedback(body({ input, output: null }), 'v1', id).output, null);
	assert.equal(validateFeedback(body({ output: null }), 'v1', id), null);
});

test('validateFeedback rejects bad shapes', () => {
	assert.equal(validateFeedback(body({ rating: 'meh' }), 'v1', id), null);
	assert.equal(
		validateFeedback(body({ input: { raw: 'x'.repeat(501), query: 'x' } }), 'v1', id),
		null,
	);
	assert.equal(validateFeedback(body({ output: { ...output, places: 'x' } }), 'v1', id), null);
	assert.equal(
		validateFeedback(
			body({ output: { ...output, places: [{ path: 'a', live: 1, stance: null, span: [0, 1] }] } }),
			'v1',
			id,
		),
		null,
	);
	assert.equal(validateFeedback(null, 'v1', id), null);
});

test('toFeedbackOutput is compact and round-trips through validation', () => {
	const parsed = extractQuery('house in austin, I dont like buy house in san jose', null, index);
	const out = toFeedbackOutput(parsed);
	assert.deepEqual(
		out.places.map((p) => `${p.path}:${p.live}:${p.stance}`),
		['tx/austin:true:null', 'ca/san-jose:false:exclude'],
	);
	assert.ok(validateFeedback(body({ output: out }), 'v1', id));
});

test('toCases dedupes by query (latest wins) and splits good / bad', () => {
	const rec = (rating, ts, query) => JSON.stringify({ v: 1, rating, ts, input: { query } });
	const { good, bad } = toCases([
		rec('bad', '2026-12-01', 'Austin'),
		rec('good', '2026-12-02', 'austin'),
		rec('bad', '2026-12-03', 'dallas'),
		'not json',
		'',
	]);
	assert.equal(good.length, 1);
	assert.equal(bad.length, 1);
	assert.equal(bad[0].input.query, 'dallas');
});

test('parseReply reads JSON from the model reply', () => {
	const r = parseReply(
		'Here: {"expected":{"places":[]},"reason":"r","confidence":"high","cause":"cue word"}',
	);
	assert.equal(r.confidence, 'high');
	assert.throws(() => parseReply('{"reason":"x"}'));
});

// Replay: every good record must still produce the same live places, with the canvas lookups.
// `anchor` / `user` places depend on the user's location, which records do not keep: skipped.
// Tagged records got their stance from the browser NLP mood (not run here): paths only.
const GOOD = 'test/fixtures/geo-canvas-feedback.good.json';
const good = existsSync(GOOD) ? JSON.parse(readFileSync(GOOD, 'utf8')) : [];
let lookups;
for (const r of good) {
	test(`feedback replay: ${r.input.query}`, async (t) => {
		lookups ??= loadLookups(index);
		// A good vote on an off-topic query has no output: it must keep finding no place.
		const live = (o) =>
			(o?.places ?? [])
				.filter((p) => p.live)
				.map((p) => (r.input.tagged ? p.path : `${p.path}:${p.stance}`))
				.sort();
		const { now, source } = await replayQuery(r.input.query, index, lookups);
		if (['anchor', 'user', 'locate'].includes(source)) return t.skip('needs the user location');
		assert.deepEqual(live(now), live(r.output));
	});
}

// Fixed bad feedback: the school name gives the place (canvas lookups on local data).
for (const [query, path, near] of [
	['find the property close to the Elsa England Elementary School', 'tx/austin'],
	['I want to buy a house nearby Elsa England Elementary School', 'tx/austin'],
	// No "School": the name is still a school, not the towns Elsa, TX and England, AR.
	['affordable home near Elsa England Elementary', 'tx/austin'],
	// A partial name takes the match nearest the user, not a longer word (Elsanor, AL).
	['find the House nearby Elsa Elementary School', 'tx/austin', 'Austin TX'],
]) {
	test(`feedback fixed: ${query}`, async () => {
		lookups ??= loadLookups(index);
		const { now, source } = await replayQuery(query, index, lookups, near);
		assert.equal(source, 'school');
		assert.deepEqual(
			now.places.filter((p) => p.live).map((p) => p.path),
			[path],
		);
	});
}

test('feedback fixed: among same-name schools the nearest to the user wins', async () => {
	lookups ??= loadLookups(index);
	const q = 'find the house nearby Elsa Elementary School';
	const michigan = await replayQuery(q, index, lookups, 'Flint MI');
	assert.deepEqual(
		michigan.now.places.filter((p) => p.live).map((p) => p.path),
		['mi/corunna'],
	);
});
