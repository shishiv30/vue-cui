// Pure end-to-end: query + user location in, place chip out. Real geo and POI data, no UI.
import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import { initialGeoData, getGeoData } from '../data/index.js';
import { buildGeoPacks, unpackGeoRows, buildGeoIndex } from '../helpers/geoQuery.ts';
import { extractQuery } from '../helpers/geoCanvas/extract.ts';
import { addRuntimePlace } from '../helpers/geoCanvas/runtimePlace.ts';
import {
	searchNearestPoiByName,
	searchPoisByName,
	nearestFirst,
	poiHref,
} from '../helpers/poiSearch.ts';
import { buildReply } from '../helpers/geoCanvas/reply.ts';
import { buildFilterLinks } from '../helpers/geoCanvas/filterLinks.ts';
import { segmentHref } from '../helpers/geoCanvas/replyLinks.ts';
import { allPoiRows } from '../server/utils/poiRows.ts';

let index;
const searchMentionedGeoByText = (text) =>
	extractQuery(text, null, index).chips.find((c) => c.geo)?.geo ?? null;
before(async () => {
	await initialGeoData();
	const packs = buildGeoPacks(getGeoData());
	index = buildGeoIndex(
		Object.entries(packs).flatMap(([state, rows]) => unpackGeoRows(state, rows)),
	);
});

/** The runtime lookups on real data; the user is at `userGeo`. */
const lookups = (userGeo) => ({
	searchGeoByText: searchMentionedGeoByText,
	searchSchoolByName: async () => undefined,
	searchGeoByPoiName: async (name, near) => {
		const row = searchNearestPoiByName(allPoiRows(), name, near ?? undefined);
		return row ? searchMentionedGeoByText(`${row.city} ${row.state}`) : null;
	},
	searchUserGeo: async () => userGeo,
});

/** search(text, userGeo): the place chip label the query ends up with. */
async function search(text, userGeo) {
	const result = extractQuery(text, null, index);
	const source = await addRuntimePlace(result, text, userGeo, lookups(userGeo));
	const place = result.chips.find((c) => c.kind === 'place' && !c.supersededBy);
	return { source, label: place?.label, state: place?.geo?.state };
}

for (const q of ['find house closer to apple office', 'I work at Apple, 3 bed']) {
	test(`"${q}" from Austin: Apple site in TX`, async () => {
		const austin = searchMentionedGeoByText('Austin TX');
		assert.equal(austin.state, 'TX');
		const r = await search(q, austin);
		assert.equal(r.source, 'anchor');
		assert.equal(r.state, 'TX');
	});
}

// Same steps as GeoCanvas: parse → runtime place → POI picks (nearest the user) → reply links.
test('"find house closer to apple office" from Austin: every reply link opens the search page', async () => {
	const q = 'find house closer to apple office';
	const austin = searchMentionedGeoByText('Austin TX');
	const result = extractQuery(q, null, index);
	await addRuntimePlace(result, q, austin, lookups(austin));
	const places = result.chips.filter((c) => c.kind === 'place' && !c.supersededBy);
	const found = places.map((chip) => ({ chip, geo: chip.geo }));
	const poi = result.chips.find((c) => c.dimension?.poi)?.dimension.poi;
	const tx = allPoiRows().filter((r) => r.state === found[0].geo.state);
	const picks = nearestFirst(
		searchPoisByName(tx, poi.name, found[0].geo, 50),
		austin,
		poi.name,
	).slice(0, 3);
	// The researched office beats a closer name-alike ("Apple Wellness Center").
	assert.equal(picks[0].name, 'Apple - Austin campus');
	const ctx = {
		geoHref: new Map(
			found.map((m) => [
				m.geo.path,
				buildFilterLinks(result, m.geo, null).find((l) => l.href).href,
			]),
		),
		chipGeo: new Map(found.map((m) => [m.chip.id, m.geo.path])),
		poiHref: poiHref(picks[0], poi.radiusMiles),
		choiceHref: new Map(),
	};
	const keys = buildReply(result, q)
		.segments.flat()
		.filter((s) => s.chipId);
	const byKind = Object.fromEntries(keys.map((s) => [s.kind, segmentHref(s, ctx)]));
	assert.ok(byKind.poi && byKind.place, JSON.stringify(keys));
	// The search page: /property/search?… (a box) or /property/<state>/<place> (a geo).
	for (const href of keys.map((s) => segmentHref(s, ctx)))
		assert.match(href, /^\/property\/(search\?|[a-z]{2}\/)/);
	assert.ok(byKind.poi.includes(encodeURIComponent(picks[0].id)), 'apple → nearest Apple POI');
});

test('nearestFirst: curated, then name match, then distance', () => {
	const from = { lat: 30.43, lng: -97.73 };
	const at = (id, name, lat) => ({ id, name, lat, lng: -97.73 });
	const rows = [
		at('a', 'Apple Wellness Center', 30.43),
		at('b', 'Apple Inc', 31.5),
		at('c', 'Apple', 31.0),
		at('curated:apple:2', 'Apple - Austin campus', 32.0),
	];
	assert.deepEqual(
		nearestFirst(rows, from, 'apple').map((r) => r.id),
		['curated:apple:2', 'c', 'b', 'a'],
	);
	// A kind of place (no name): distance only.
	assert.deepEqual(
		nearestFirst(rows, from).map((r) => r.id),
		['a', 'c', 'b', 'curated:apple:2'],
	);
});
