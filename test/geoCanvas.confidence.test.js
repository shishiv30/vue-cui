import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import { initialGeoData, getGeoData } from '../data/index.js';
import {
	buildGeoPacks,
	unpackGeoRows,
	buildGeoIndex,
	pickGeoMentions,
	AMBIGUITY_GAP,
} from '../helpers/geoQuery.ts';
import { extractQuery, WHY } from '../helpers/geoCanvas/extract.ts';

let index;
before(async () => {
	await initialGeoData();
	const packs = buildGeoPacks(getGeoData());
	index = buildGeoIndex(
		Object.entries(packs).flatMap(([state, rows]) => unpackGeoRows(state, rows)),
	);
});
const place = (p) => p.chips.find((c) => c.kind === 'place' && !c.supersededBy);

test('every chip has a source and a level; no `corrected` field', () => {
	for (const q of [
		'homes in austan under 500k',
		'elementary school near austin',
		'austin tx 3 bed',
	]) {
		for (const c of extractQuery(q, null, index).chips) {
			assert.ok(['regex', 'alias', 'fuzzy', 'pos'].includes(c.source), `${q}: ${c.id}`);
			assert.ok(['exact', 'fuzzy', 'guessed'].includes(c.level), `${q}: ${c.id}`);
			assert.equal('corrected' in c, false);
		}
	}
});

test('level: exact, fuzzy (spell fix), guessed (leftover words)', () => {
	assert.equal(place(extractQuery('homes in austin', null, index)).level, 'exact');
	const fixed = place(extractQuery('homes in austan', null, index));
	assert.deepEqual([fixed.source, fixed.level], ['fuzzy', 'fuzzy']);
	const loose = place(extractQuery('homes in zzyzx', null));
	assert.deepEqual([loose.source, loose.level], ['pos', 'guessed']);
});

test('close same-name places come back as a choice, not a guess', () => {
	const chip = place(extractQuery('homes in columbus', null, index));
	assert.equal(chip.level, 'guessed');
	assert.ok(chip.choices.length >= 2);
	assert.equal(chip.choices[0].path, chip.geo.path);
	assert.notEqual(chip.choices[0].state, chip.choices[1].state);
});

test('a named state or a clear winner needs no choice', () => {
	assert.equal(place(extractQuery('homes in columbus ohio', null, index)).choices, undefined);
	assert.equal(place(extractQuery('homes in austin', null, index)).choices, undefined);
});

test('signals split a close choice: user location, then previous search', () => {
	const opts = place(extractQuery('homes in columbus', null, index)).choices;
	const [first, other] = opts;
	const byUser = place(extractQuery('homes in columbus', null, index, undefined, { user: other }));
	assert.equal(byUser.geo.path, other.path);
	assert.equal(byUser.choices, undefined);
	const byPrev = place(
		extractQuery('homes in columbus', null, index, undefined, { previous: [other] }),
	);
	assert.equal(byPrev.geo.path, other.path);
	// user location wins over previous search
	const both = place(
		extractQuery('homes in columbus', null, index, undefined, { user: first, previous: [other] }),
	);
	assert.equal(both.geo.path, first.path);
});

// One query per WHY value: the chip that lost (overlap: the winner) says why.
const WHY_CASES = [
	['overlap', 'elementary school near austin', 'won:longer-phrase'],
	['negation', 'homes in dallas, not austin', 'excluded:negation'],
	['compare', 'austin is nicer than dallas', 'lost:compare'],
	['changeOfMind', 'austin. no wait, new york', 'superseded:change-of-mind'],
	['contrast', 'i love austin but dallas is cheaper', 'superseded:contrast'],
	['laterMention', 'homes in austin then dallas', 'superseded:later-mention'],
	['laterFilter', '3 bed in denver, actually 4 bed', 'superseded:later-filter'],
	['typo', 'homes in austan', 'fuzzy:typo'],
	['ambiguous', 'homes in columbus', 'ambiguous:close-candidates'],
];
for (const [type, q, why] of WHY_CASES) {
	test(`why ${type}: ${q}`, () => {
		assert.equal(WHY[type], why);
		assert.ok(
			extractQuery(q, null, index).chips.some((c) => c.why === why),
			q,
		);
	});
}

test('why covers every WHY value', () => {
	assert.deepEqual(WHY_CASES.map((c) => c[0]).sort(), Object.keys(WHY).sort());
});

test('typo vs real word: a real word is never marked fuzzy', () => {
	const real = extractQuery('homes in austin', null, index).chips;
	assert.ok(real.every((c) => c.why !== WHY.typo && c.level !== 'fuzzy'));
	assert.ok(extractQuery('homes in austan', null, index).chips.some((c) => c.why === WHY.typo));
});

test('AMBIGUITY_GAP boundary: just inside asks, just outside picks', () => {
	const city = (state, population) => ({
		type: 'city',
		name: 'Testville',
		state,
		path: `${state.toLowerCase()}/testville`,
		lat: 0,
		lng: 0,
		population,
		parent: '',
		words: ['testville'],
	});
	const cand = (items) => ({ from: 0, to: 0, items, upper: false, corrected: false });
	const big = 1_000_000;
	// score diff = log10((big + 1) / (small + 1)): 0.82 (inside) and 1.05 (outside) vs gap 1.0
	assert.equal(AMBIGUITY_GAP, 1.0);
	const inside = pickGeoMentions([cand([city('AA', big), city('BB', 150_000)])]);
	assert.equal(inside[0].choices?.length, 2);
	const outside = pickGeoMentions([cand([city('AA', big), city('BB', 90_000)])]);
	assert.equal(outside[0].choices, undefined);
	// one option per state: a second place in the same state is not a choice
	const sameState = pickGeoMentions([cand([city('AA', big), city('AA', 150_000)])]);
	assert.equal(sameState[0].choices, undefined);
});
