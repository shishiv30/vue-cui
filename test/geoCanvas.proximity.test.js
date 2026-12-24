import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import { initialGeoData, getGeoData } from '../data/index.js';
import { buildGeoPacks, unpackGeoRows, buildGeoIndex } from '../helpers/geoQuery.ts';
import { extractQuery } from '../helpers/geoCanvas/extract.ts';
import { addRuntimePlace } from '../helpers/geoCanvas/runtimePlace.ts';
import { PROXIMITY_CUES } from '../data/comps/geoCanvasVocab.js';

let index;
before(async () => {
	await initialGeoData();
	const packs = buildGeoPacks(getGeoData());
	index = buildGeoIndex(
		Object.entries(packs).flatMap(([state, rows]) => unpackGeoRows(state, rows)),
	);
});

const parse = (q) => extractQuery(q, null, index);
const live = (q) => parse(q).chips.filter((c) => !c.supersededBy);
const places = (q) =>
	live(q)
		.filter((c) => c.kind === 'place')
		.map((c) => c.label);
const dim = (q, type) => live(q).filter((c) => c.dimension?.type === type);
const nearMe = (q) => live(q).filter((c) => c.dimension?.derive === 'userLocation');
const poi = (q) => dim(q, 'poi').map((c) => c.dimension.poi);
const school = (q) => dim(q, 'school');

const { near, scoped } = PROXIMITY_CUES;
const NAMES = ['Elsa England Elementary', 'Elsa England Elementary School', 'Westlake High School'];

// Every cue × target kind.
for (const cue of [...near, ...scoped]) {
	const weak = PROXIMITY_CUES.weak.includes(cue);
	if (!scoped.includes(cue)) {
		test(`cue "${cue}" + me: Near Me`, () => assert.equal(nearMe(`homes ${cue} me`).length, 1));
		test(`cue "${cue}" + a coffee shop: POI`, () => {
			const p = poi(`home ${cue} a coffee shop`);
			assert.equal(p.length, 1);
			assert.deepEqual(p[0].categoryIds, ['cafe']);
		});
		if (!weak)
			test(`cue "${cue}" + Round Rock: place`, () => {
				assert.deepEqual(places(`home ${cue} Round Rock`), ['Round Rock, TX']);
				assert.equal(poi(`home ${cue} Round Rock`).length, 0);
			});
	}
	for (const name of NAMES)
		for (const form of [name, name.toLowerCase(), name.toUpperCase()])
			test(`cue "${cue}" + ${form}: school, no place`, () => {
				const q = `house ${cue} ${form}`;
				assert.equal(school(q).length, 1, 'school chip');
				assert.deepEqual(places(q), []);
			});
}

test('priority: school only', () => {
	for (const q of ['near Austin High School', 'near austin high school']) {
		assert.equal(school(q).length, 1, q);
		assert.deepEqual(places(q), [], q);
	}
});
test('in elsa england elementary: school, not Elsa TX', () => {
	assert.equal(school('in elsa england elementary').length, 1);
	assert.deepEqual(places('in elsa england elementary'), []);
});
test('house in Austin TX near Plano High School: place + school', () => {
	const q = 'house in Austin TX near Plano High School';
	assert.deepEqual(places(q), ['Austin, TX']);
	assert.equal(school(q).length, 1);
});
test('close to my office in Austin: Near Me + place', () => {
	const q = 'close to my office in Austin';
	assert.equal(nearMe(q).length, 1);
	assert.deepEqual(places(q), ['Austin, TX']);
});
test('I work at Apple, homes in Cupertino: workplace anchor + place', () => {
	const q = 'I work at Apple, homes in Cupertino';
	assert.deepEqual(places(q), ['Cupertino, CA']);
	assert.equal(poi(q)[0].kind, 'anchor');
	assert.equal(poi(q)[0].name, 'apple');
	assert.equal(poi(q)[0].workplace, true);
});
test('near Harker: anchor, not a workplace', () => {
	const p = poi('near Harker')[0];
	assert.equal(p.kind, 'anchor');
	assert.ok(!p.workplace);
});
test('in Round Rock near a park: place + POI', () => {
	const q = 'in Round Rock near a park';
	assert.deepEqual(places(q), ['Round Rock, TX']);
	assert.deepEqual(poi(q)[0].categoryIds, ['park']);
});
test('close to me and a gym: Near Me + gym', () => {
	const q = 'close to me and a gym';
	assert.equal(nearMe(q).length, 1);
	assert.deepEqual(poi(q)[0]?.categoryIds, ['gym']);
});
test('near downtown Austin: place', () => {
	assert.equal(poi('near downtown Austin').length, 0);
	assert.ok(places('near downtown Austin').length >= 1);
});
test('by the beach: POI water', () => {
	assert.equal(poi('by the beach')[0].kind, 'category');
});
test('near Whole Foods Austin: grocery brand (pinned)', () => {
	const p = poi('near Whole Foods Austin')[0];
	assert.equal(p.name, 'whole foods');
});
test('closer to Round rock with preschool support: place + preschool (pinned)', () => {
	const q = 'closer to Round rock with preschool support';
	assert.deepEqual(places(q), ['Round Rock, TX']);
});

// Negation: the chip is struck or absent, nothing is asked.
for (const q of [
	'not near me',
	'homes not around me',
	"don't want to be near Elsa England Elementary",
	"wouldn't live close to a bar",
	"won't be by my office",
	'avoid being near a highway',
]) {
	test(`negated: ${q}`, () => {
		assert.deepEqual(nearMe(q), []);
		assert.deepEqual(poi(q), []);
		assert.deepEqual(school(q), []);
	});
}

// Guards.
test('around 700k stays a price', () => {
	assert.deepEqual(poi('homes around 700k'), []);
	assert.ok(live('homes around 700k').some((c) => c.dimension?.filter));
});
test('by transit stays travel', () => {
	assert.deepEqual(poi('under 45 minutes by transit to downtown Chicago'), []);
});
test('on Main St / on Park Ave give no POI', () => {
	assert.deepEqual(poi('homes on Main St'), []);
	assert.deepEqual(poi('homes on Park Ave'), []);
});
test('high crime area gives no school', () => assert.deepEqual(school('high crime area'), []));
test('not near me but close to Austin: struck Near Me + Austin', () => {
	const q = 'not near me but close to Austin';
	assert.deepEqual(nearMe(q), []);
	assert.ok(parse(q).chips.some((c) => c.dimension?.derive === 'userLocation' && c.supersededBy));
	assert.deepEqual(places(q), ['Austin, TX']);
});

// Runtime place: who may ask for the user's location.
const here = { name: 'Plano', state: 'TX', type: 'city', path: 'tx/plano', lat: 33, lng: -97 };
const stubs = () => {
	const calls = { searchUserGeo: 0, searchSchoolByName: 0, searchGeoByPoiName: 0 };
	return {
		calls,
		lookups: {
			searchGeoByText: () => here,
			searchSchoolByName: async () => {
				calls.searchSchoolByName++;
				return undefined;
			},
			searchGeoByPoiName: async () => {
				calls.searchGeoByPoiName++;
				return null;
			},
			searchUserGeo: async () => {
				calls.searchUserGeo++;
				return here;
			},
		},
	};
};
const runtime = async (q) => {
	const s = stubs();
	await addRuntimePlace(parse(q), q, null, s.lookups);
	return s.calls;
};
test('runtime: workplace, named place and self locate (nearest site to the user)', async () => {
	assert.equal((await runtime('I work at Apple, 3 bed')).searchUserGeo, 1);
	assert.equal((await runtime('find house closer to apple office')).searchUserGeo, 1);
	assert.equal((await runtime('homes near me')).searchUserGeo, 1);
	assert.equal((await runtime('3 bed near Harker')).searchUserGeo, 1);
});
test('runtime: a negated school looks up nothing', async () => {
	const neg = await runtime("don't want to be near Elsa England Elementary");
	assert.equal(neg.searchSchoolByName + neg.searchUserGeo, 0);
});
test('runtime: a named school looks up the nearest match; none found keeps the user city', async () => {
	for (const q of [
		'near Elsa England Elementary',
		'find the House nearby Elsa Elementary School',
	]) {
		const s = stubs();
		const result = parse(q);
		assert.equal(await addRuntimePlace(result, q, null, s.lookups), 'user', q);
		assert.deepEqual([s.calls.searchUserGeo, s.calls.searchSchoolByName], [1, 1], q);
	}
});
test('runtime: no place and no location: a unique school name gives its city, else ask', async () => {
	const s = stubs();
	s.lookups.searchUserGeo = async () => null;
	const q = 'near Elsa England Elementary';
	for (const [isOnly, source] of [
		[true, 'school'],
		[false, 'locate'],
	]) {
		s.lookups.searchSchoolByName = async () => ({
			school: { city: 'Austin', state: 'TX' },
			isOnly,
		});
		assert.equal(await addRuntimePlace(parse(q), q, null, s.lookups), source);
	}
});
test('runtime: a typed place or state keeps the school search there', async () => {
	for (const q of [
		'find the House nearby Elsa Elementary School in TX',
		'find the House nearby Elsa Elementary School in Austin',
	]) {
		const s = stubs();
		assert.equal(await addRuntimePlace(parse(q), q, null, s.lookups), 'typed', q);
		assert.equal(s.calls.searchUserGeo, 0, q);
	}
});
