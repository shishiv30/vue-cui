/**
 * Search paths by Context (user location) / GEO / POI: REQ-20261222-geo-search-paths.
 * Real geo, school and POI data; the same pure steps as GeoCanvas, no UI.
 */
import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import { loadIndex, loadLookups } from '../server/geoCanvas/replay.ts';
import { allPoiRows } from '../server/utils/poiRows.ts';
import { allSchoolRows } from '../server/utils/schoolRows.js';
import { extractQuery } from '../helpers/geoCanvas/extract.ts';
import { addRuntimePlace } from '../helpers/geoCanvas/runtimePlace.ts';
import { buildFilterLinks } from '../helpers/geoCanvas/filterLinks.ts';
import { segmentHref } from '../helpers/geoCanvas/replyLinks.ts';
import { searchPoisByCategory, poiCenter, poiHref } from '../helpers/poiSearch.ts';
import { searchSchoolsByName, pickSchool, schoolHref } from '../helpers/schoolSearch.ts';
import { getFilterByQuery } from '../helpers/filter.ts';
import { milesBetween } from '../helpers/geo.ts';

let index;
let lookups;
let austin;
before(async () => {
	index = await loadIndex();
	lookups = loadLookups(index);
	austin = lookups.searchGeoByText('Austin TX');
});

/** `user`: the city the browser gives, null = denied. */
async function run(q, user) {
	const asked = { count: 0 };
	const result = extractQuery(q, null, index);
	const source = await addRuntimePlace(result, q, null, {
		...lookups,
		searchUserGeo: async () => (asked.count++, user),
	});
	const live = result.chips.filter((c) => !c.supersededBy);
	return {
		result,
		source,
		asked: asked.count,
		geo: live.find((c) => c.kind === 'place')?.geo,
		poi: live.find((c) => c.dimension?.poi)?.dimension.poi,
	};
}
const geoHref = (r) => buildFilterLinks(r.result, r.geo).find((l) => l.href).href;

test('only GEO: the plain geo path, no location asked', async () => {
	for (const [q, href] of [
		['homes in Austin', '/property/tx/austin'],
		['homes in 78701', '/property/tx/78701'],
		['homes in Texas', '/property/tx'],
	]) {
		const r = await run(q, austin);
		assert.deepEqual([r.source, r.asked, geoHref(r)], ['typed', 0, href], q);
	}
});

test('GEO + POI: nearest the typed city, not the user; the link keeps the filters', async () => {
	const r = await run('3 bed near a hospital in Dallas', austin);
	assert.deepEqual([r.source, r.asked, r.geo.path], ['typed', 0, 'tx/dallas']);
	const center = poiCenter(r.geo, true, austin, austin);
	assert.equal(center, r.geo);
	const tx = allPoiRows().filter((p) => p.state === 'TX');
	const [first] = searchPoisByCategory(tx, r.poi.categoryIds, center, 10);
	assert.ok(milesBetween(r.geo, first) < 10);
	const url = new URL(poiHref(first, 1, geoHref(r).split('?')[1]), 'http://x');
	assert.equal(url.pathname, '/property/search');
	assert.equal(url.searchParams.get('poi[]'), first.id);
	const filter = getFilterByQuery(Object.fromEntries(url.searchParams));
	assert.equal(filter.bed.min, 3);
	assert.ok(filter.box.ne.lat > filter.box.sw.lat);
});

test('only POI: the location is asked; from the user', async () => {
	for (const q of ['3 bed near a hospital', 'homes near Google']) {
		const r = await run(q, austin);
		assert.deepEqual([r.asked, r.geo.path], [1, 'tx/austin'], q);
		const point = { lat: 30.5, lng: -97.7 };
		assert.equal(poiCenter(r.geo, false, austin, point), point);
		assert.equal(poiCenter(r.geo, false, austin, null), austin);
	}
});

test('only POI, location denied: no place guessed', async () => {
	for (const q of ['homes near a hospital', 'homes near Google', 'I work at Apple, 3 bed']) {
		const r = await run(q, null);
		assert.deepEqual([r.source, r.asked, r.geo], ['locate', 1, undefined], q);
	}
});

test('school: search by its id; denied works only for a unique name', async () => {
	const r = await run('homes near Elsa England Elementary School', null);
	assert.deepEqual([r.source, r.geo.path], ['school', 'tx/austin']);
	const name = ['elsa', 'england'];
	const { school } = pickSchool(searchSchoolsByName(allSchoolRows(), { name }), name);
	assert.match(schoolHref(school), /^\/property\/tx\/austin\/\d+_school$/);
	assert.equal((await run('homes near Washington Elementary School', null)).source, 'locate');
});

test('a state has no center: the user in that state, else null', async () => {
	const { geo } = await run('hospital in Texas', austin);
	assert.equal(geo.type, 'state');
	assert.equal(poiCenter(geo, true, austin, null), austin);
	assert.equal(poiCenter(geo, true, lookups.searchGeoByText('Columbus OH'), null), null);
	assert.equal(poiCenter(geo, true, null, null), null);
});

test('reply links: school word → school search; no city link → the POI link', () => {
	const ctx = {
		geoHref: new Map(),
		chipGeo: new Map([['p', 'tx/austin']]),
		choiceHref: new Map(),
		poiHref: '/poi',
	};
	assert.equal(segmentHref({ text: '3 bed', chipId: 'f', kind: 'filter' }, ctx), '/poi');
	const school = { ...ctx, poiHref: undefined, schoolHref: '/school', schoolChipId: 's' };
	school.geoHref = new Map([['tx/austin', '/city']]);
	assert.equal(segmentHref({ text: 'schools', chipId: 's', kind: 'filter' }, school), '/school');
	assert.equal(segmentHref({ text: 'Austin', chipId: 'p', kind: 'place' }, school), '/city');
});
