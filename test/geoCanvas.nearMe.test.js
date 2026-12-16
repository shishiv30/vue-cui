import { test } from 'node:test';
import assert from 'node:assert/strict';
import { extractQuery } from '../helpers/geoCanvas/extract.ts';
import { buildGeoIndex } from '../helpers/geoQuery.ts';

const EMPTY = buildGeoIndex([]);
const nearMe = (q) =>
	extractQuery(q, null, EMPTY).chips.find((c) => c.dimension?.derive === 'userLocation');

// A wanted "near me" phrase is live; a negated one is struck (the canvas then skips geolocation).
for (const q of [
	'homes near me',
	'condos around me',
	'schools close to me',
	'houses in my area',
	'rent near my current location',
	'homes around here',
	'parks where i am',
	'coffee near my location',
	'3 bed nearest to me',
	"I want to buy a house closer to my work place, I'm in my office now",
	'homes near my office',
	'buy the best value house closer to me',
	// feedback (bad, 2026-12-16): "here" phrasing
	'find a house close to here',
	'condo in this area',
]) {
	test(`near me hit: ${q}`, () => {
		const chip = nearMe(q);
		assert.ok(chip, 'chip');
		assert.ok(!chip.supersededBy, 'not struck');
	});
}

for (const q of ['not near me', 'homes not around me', 'homes but not in my area']) {
	test(`near me negated: ${q}`, () => {
		const chip = nearMe(q);
		assert.ok(!chip || chip.supersededBy, 'struck or absent');
	});
}
