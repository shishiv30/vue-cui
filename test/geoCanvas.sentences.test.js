import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import { initialGeoData, getGeoData } from '../data/index.js';
import { buildGeoPacks, unpackGeoRows, buildGeoIndex } from '../helpers/geoQuery.ts';
import { extractQuery } from '../helpers/geoCanvas/extract.ts';
import sentences from './fixtures/geoCanvasSentences.js';
import { mergeFilter } from '../helpers/filter.ts';

let index;
before(async () => {
	await initialGeoData();
	const packs = buildGeoPacks(getGeoData());
	index = buildGeoIndex(
		Object.entries(packs).flatMap(([state, rows]) => unpackGeoRows(state, rows)),
	);
});

for (const [sentence, path] of sentences) {
	test(`one place: ${path}`, () => {
		const places = extractQuery(sentence, null, index).chips.filter(
			(c) => c.kind === 'place' && !c.supersededBy,
		);
		assert.deepEqual(
			places.map((c) => c.geo.path),
			[path],
			`got ${places.map((c) => `${c.label} (${c.original})`).join(' | ')}`,
		);
	});
}

test('the raw sentence is kept; noise corrections are not shown', () => {
	const [sentence] = sentences[0];
	const parsed = extractQuery(sentence, null, index);
	assert.equal(parsed.rawQuery, sentence);
	const place = parsed.chips.find((c) => c.kind === 'place');
	assert.equal(place.label, 'Austin, TX');
	assert.deepEqual(
		place.spans.map(([a, b]) => sentence.slice(a, b)),
		['austin', 'tx', 'teaxs'],
	);
	assert.deepEqual(
		parsed.corrections.map((c) => c.corrected),
		['texas'],
	);
});

// The query streams: a later place / filter replaces an earlier one; the earlier is kept, struck.
const CHANGES = [
	{
		q: "tell me where is the best place to live in austin with 2b 2b 300k buget, no let's change to another city san mateo ca",
		final: ['ca/san-mateo'],
		replaced: ['tx/austin'],
		filter: { bed: { min: 2 }, bath: { min: 2 }, price: { max: 300000 } },
	},
	{
		// A change of mind resets "austin is better"; Round Rock (said after) wins.
		q: 'san jose I like it  but austin is better place for live,I want to get a house with 2d 2bath, no actrally I change my mind, I want 3bd 2ba house and close to round rock tx, I want to close to round rock, tx which is city in north of austin',
		final: ['tx/round-rock'],
		replaced: ['ca/san-jose', 'tx/austin'],
	},
	{
		// The place named right after a change of mind beats a bigger earlier one.
		q: 'dallas is better for me, no wait I changed my mind, plano is the one',
		final: ['tx/plano'],
		replaced: ['tx/dallas'],
	},
	{
		q: 'homes in denver, actually make it boulder colorado',
		final: ['co/boulder'],
		replaced: ['co/denver'],
	},
	{ q: 'condo in miami or orlando florida', final: ['fl/miami', 'fl/orlando'], replaced: [] },
	{
		q: 'seattle 2b under 500k, wait 3b under 700k',
		final: ['wa/seattle'],
		replaced: [],
		filter: { bed: { min: 3 }, price: { max: 700000 } },
		struck: 2,
	},
];
for (const c of CHANGES) {
	test(`later wins: ${c.q.slice(0, 48)}`, () => {
		const parsed = extractQuery(c.q, null, index);
		const places = parsed.chips.filter((x) => x.kind === 'place');
		assert.deepEqual(
			places.filter((x) => !x.supersededBy).map((x) => x.geo.path),
			c.final,
		);
		assert.deepEqual(
			places.filter((x) => x.supersededBy).map((x) => x.geo.path),
			c.replaced,
		);
		if (c.filter) {
			const live = parsed.chips.filter((x) => x.dimension?.filter && !x.supersededBy);
			assert.deepEqual(mergeFilter({}, ...live.map((x) => x.dimension.filter)), c.filter);
		}
		if (c.struck) {
			assert.equal(parsed.chips.filter((x) => x.dimension && x.supersededBy).length, c.struck);
		}
	});
}

// Want score: "not / dont like / too hot" sink a place; "prefer / rather / instead of" lift one.
// Each case runs without NLP tags (rules only) and with winkNLP tags (negation flags).
const PREFS = [
	['I like austin but not dallas', ['tx/austin']],
	["I don't like austin, I prefer dallas", ['tx/dallas']],
	['I dont really like austin, dallas is nice', ['tx/dallas']],
	['I like austin but would rather pick dallas', ['tx/dallas']],
	['I like austin, but dallas is too hot', ['tx/austin']],
	['I love denver more than boulder', ['co/denver']],
	['denver instead of boulder', ['co/denver']],
	['seattle not portland', ['wa/seattle']],
	['not miami, tampa', ['fl/tampa']],
	['rather than denver, colorado springs', ['co/colorado-springs']],
	['austin is too expensive, maybe san antonio', ['tx/san-antonio']],
	['dallas, or maybe houston', ['tx/dallas', 'tx/houston']],
	['looking 3 bedroom house not too expensive near dallas texas', ['tx/dallas']],
];
let nlp;
before(async () => {
	const { default: winkNLP } = await import('wink-nlp');
	const { default: model } = await import('wink-eng-lite-web-model');
	nlp = winkNLP(model);
});
for (const [q, paths] of PREFS) {
	test(`want: ${q}`, async () => {
		const { tagText } = await import('../client/src/components/geoCanvas/tagger.ts');
		for (const tags of [null, tagText(nlp, q)]) {
			const live = extractQuery(q, tags, index).chips.filter(
				(c) => c.kind === 'place' && !c.supersededBy,
			);
			assert.deepEqual(
				live.map((c) => c.geo.path).sort(),
				paths,
				tags ? 'with tags' : 'rules only',
			);
		}
	});
}

test('want: filters (not / or)', () => {
	const types = (q) =>
		extractQuery(q, null, index)
			.chips.filter((c) => c.dimension?.filter?.propertyType && !c.supersededBy)
			.flatMap((c) => c.dimension.filter.propertyType);
	assert.deepEqual(types('condo but not townhouse in austin'), ['condo']);
	assert.deepEqual([...new Set(types('townhouse or a condo in orlando'))].sort(), [
		'condo',
		'townhouse',
	]);
	const price = extractQuery('houston instead of austin under 400k', null, index).chips.find(
		(c) => c.dimension?.filter?.price?.max,
	);
	assert.equal(price.supersededBy, undefined);
});

// High-severity fixes from the monkey test (notes/geo-canvas-monkey-test.md, A1–A5).
const GUARDS = [
	// A1: "area" is not a neighborhood hint; a type hint never jumps to another state.
	['looking in the greater austin texas area under 600k', ['tx/austin']],
	// A2: a lowercase state code right after a city counts.
	['springfield mo', ['mo/springfield']],
	['portland or 3 bed', ['or/portland']],
	// A3: everyday words need a cue; a cue makes them places again.
	['I hope to find a nice home soon', []],
	['a paradise for my family', []],
	['liberty and justice, want quiet street', []],
	['independence day weekend open house', []],
	['moving to hope arkansas', ['ar/hope']],
	['homes in paradise ca', ['ca/paradise']],
	['boulder condos', ['co/boulder']],
	// A4: people are not places.
	['my friend Jackson wants a house', []],
	['Madison likes dogs so need a fence', []],
	['my wife wants austin', ['tx/austin']],
	['jackson ms 3 bed', ['ms/jackson']],
	// A5: nicknames and Saint / Fort short forms.
	['homes in nyc under 800k', ['ny/new-york']],
	['3 bed sf', ['ca/san-francisco']],
	['philly rowhouse', ['pa/philadelphia']],
	['vegas condo', ['nv/las-vegas']],
	['washington dc', ['dc/washington']],
	['st. louis', ['mo/st-louis']],
	['ft worth', ['tx/fort-worth']],
];
for (const [q, paths] of GUARDS) {
	test(`guard: ${q}`, () => {
		const live = extractQuery(q, null, index).chips.filter(
			(c) => c.kind === 'place' && !c.supersededBy,
		);
		assert.deepEqual(live.map((c) => c.geo.path).sort(), paths);
	});
}

// Household: counted people size the bedrooms; live-in parents add a multigenerational wish.
const HOUSEHOLDS = [
	[
		'I would like to live in austin somehow I have to move to CO keystone with my kids I have 3 boy 1 girl and my wife parents',
		5,
		true,
	],
	['2 kids and my wife, denver', 2, false],
	['me and my wife with 2 boys and 2 girls in plano', 3, false],
	['3 bed in austin for my 4 kids', 3, false],
];
for (const [q, beds, multiGen] of HOUSEHOLDS) {
	test(`household: ${q}`, () => {
		const live = extractQuery(q, null, index).chips.filter((c) => !c.supersededBy);
		const filter = mergeFilter({}, ...live.map((c) => c.dimension?.filter));
		assert.equal(filter.bed?.min, beds);
		assert.equal(
			live.some((c) => c.dimension?.value === 'multiGen'),
			multiGen,
		);
	});
}
