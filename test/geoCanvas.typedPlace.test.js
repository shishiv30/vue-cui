/** GEO-05: typed points and street addresses in the search text. Real local data, no network. */
import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import { blankTyped, findTypedPlace, resolveTyped } from '../helpers/geoCanvas/typedPlace.ts';
import { validateFeedback } from '../helpers/geoCanvas/feedback.ts';
import { extractQuery } from '../helpers/geoCanvas/extract.ts';
import { getCanvasLinks } from '../helpers/canvasLinks.ts';
import {
	buildGeoIndex,
	buildGeoPacks,
	searchNearestGeoByPoint,
	unpackGeoRows,
} from '../helpers/geoQuery.ts';
import { initialGeoData, getGeoData } from '../data/index.js';
import { searchAddressByStreet } from '../server/utils/addressMatch.ts';

let index;
before(async () => {
	await initialGeoData();
	const packs = Object.entries(buildGeoPacks(getGeoData()));
	index = buildGeoIndex(packs.flatMap(([state, rows]) => unpackGeoRows(state, rows)));
});
const lookups = {
	searchGeoByPoint: async (lat, lng) => searchNearestGeoByPoint(index, lat, lng)?.city || null,
	searchAddressByStreet: async (query) => searchAddressByStreet(query),
};
const search = async (q) => {
	const typed = findTypedPlace(q);
	const parsed = extractQuery(blankTyped(q, typed), null, index);
	const at = typed ? await resolveTyped(parsed, q, typed, lookups) : {};
	return { parsed, at, places: parsed.chips.filter((c) => c.kind === 'place' && !c.supersededBy) };
};

for (const q of [
	'homes near 30.2672, -97.7431',
	'30.267,-97.743',
	'(30.26720, -97.74310)',
	'lat 30.2672 lng -97.7431 condos',
	'homes at 30.2672° N, 97.7431° W',
	'30.2672 -97.7431',
]) {
	test(`typed point: ${q}`, async () => {
		const { places, at, parsed } = await search(q);
		assert.equal(places.length, 1);
		assert.equal(places[0].geo.name, 'Austin');
		assert.deepEqual([at.spot.lat, at.spot.lng], [30.267, -97.743]);
		assert.ok(!parsed.dimensions.some((d) => d.type === 'price'), 'no price from digits');
	});
}

for (const q of [
	'2,3 bed homes in Austin',
	'3.5 bath, 2.25 acre lot',
	'budget 450,000 to 500,000',
	'price 1.25, 1.50 million',
	'homes in 78701-1234',
	'call 512-555-0134 about homes',
	'512.555.0134',
	'1,800 sqft 2 car garage',
	'30.27, 97.74',
	'interest 6.25, 30.50 down',
	'3 bed 2 bath drive 10 minutes',
	'2000 sqft corner lot on Main St',
	'built after 1990 near Oak Hill Road',
	'4 bedroom home Austin Ave',
	'$500 a month place',
	'5 min walk to a great place',
	'2 story house with a circle drive',
]) {
	test(`not a typed place: ${q}`, () => {
		assert.equal(findTypedPlace(q), null);
	});
}

test('a street we know searches around it', async () => {
	const { at, places } = await search('homes near 2026 Guadalupe Street, Austin TX');
	assert.equal(places[0].geo.name, 'Austin');
	assert.equal(at.approximate, undefined);
	assert.deepEqual([at.spot.lat, at.spot.lng], [30.283, -97.743]);
});

test('an unknown street answers the zip, not a point', async () => {
	const { at, places } = await search('99999 Nowhere Lane, Austin, TX 78701');
	assert.equal(places[0].geo.name, '78701');
	assert.deepEqual([at.spot, at.approximate], [undefined, '78701, TX']);
});

test('an unknown street answers the city; the street name is not a place', async () => {
	const { at, places } = await search('12 Dallas Ave, Austin TX');
	assert.deepEqual(
		places.map((c) => c.geo.name),
		['Austin'],
	);
	assert.equal(at.spot, undefined);
});

test('a street with no city or zip places nothing', async () => {
	const { at, places } = await search('123 Main St');
	assert.deepEqual([places.length, at.approximate, at.spot], [0, '', undefined]);
});

test('links of a typed point: box around it, not the city center', async () => {
	const { parsed, at, places } = await search('homes within 5 miles of 30.2672, -97.7431');
	const links = getCanvasLinks({
		parsed,
		found: places.map((chip) => ({ chip, geo: chip.geo, profile: null })),
		schools: new Map(),
		pois: new Map(),
		isTyped: true,
		spot: at.spot,
	});
	const near = [...links.events.values()].find((e) => e.filterId === 'nearMe');
	assert.match(near.label, /^Near this point/);
	assert.match(near.href, /\/property\/search\?/);
});

test('a typed point leaves no feedback record', () => {
	const id = () => 'id';
	const body = (raw) => ({ rating: 'bad', input: { raw, query: raw, searched: false } });
	assert.equal(validateFeedback(body('near 30.2672, -97.7431'), '1', id), null);
	assert.ok(validateFeedback(body('near Austin'), '1', id));
});
