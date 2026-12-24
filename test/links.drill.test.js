/**
 * LNK-06, the drill of docs/integration/links/guide.md: a second content type with mock data.
 * It brings only its `ContentType`; filter, link and geo code are used as they are.
 */
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { formatFilter, parseFilter } from '../helpers/filterFormat.ts';
import { toAddressGeo } from '../helpers/geo.ts';
import { getReferenceLinks } from '../helpers/referenceLinks.ts';
import { buildLink, CONTENT_TYPES, filterQueryOf, parseLink } from '../helpers/searchLink.ts';

const CREATURE = {
	type: 'creature',
	fields: [
		{ key: 'year', kind: 'range' },
		{ key: 'element', kind: 'many', values: ['fire', 'water'] },
		{ key: 'habitat', kind: 'one', values: ['cave', 'lake'], inPath: { cave: 'caves' } },
		{ key: 'wild', kind: 'flag' },
		{ key: 'den', kind: 'ids' },
		{ key: 'size', kind: 'number' },
	],
};
const TYPES = [...CONTENT_TYPES, CREATURE];
const AUSTIN = { name: 'Austin', state: 'TX', path: 'tx/austin', type: 'city' };
const FILTER = { year: { min: 1900, max: 1950 }, element: ['fire', 'water'], wild: true };

const roundTrip = (search) => {
	const href = buildLink(search, TYPES);
	const read = parseLink(href, TYPES);
	assert.ok(read, href);
	assert.equal(buildLink(read, TYPES), href);
	assert.deepEqual(read.filter, search.filter, href);
	return href;
};

describe('a second content type', () => {
	test('filters format and parse', () => {
		const filter = { ...FILTER, habitat: 'lake', den: ['A1'], size: 20 };
		assert.deepEqual(parseFilter(CREATURE.fields, formatFilter(CREATURE.fields, filter)), filter);
		assert.deepEqual(parseFilter(CREATURE.fields, 'element[]=air&habitat=sea&bed=3_'), {});
	});

	test('links: place, path word, box, roam and item', () => {
		const type = 'creature';
		assert.equal(
			roundTrip({ type, geo: AUSTIN, filter: { habitat: 'cave', year: { max: 1950 } } }),
			'/creature/tx/austin/caves?year=_1950',
		);
		const box = { ne: { lat: 30.3, lng: -97.6 }, sw: { lat: 30.2, lng: -97.8 }, zoom: 14 };
		assert.match(roundTrip({ type, roam: true, box, filter: FILTER }), /^\/creature\/search\?ne=/);
		assert.equal(roundTrip({ type, item: 'X 1', filter: {} }), '/creature/detail_X%201');
		assert.equal(
			filterQueryOf('/creature/tx/austin/caves?wild=true', TYPES),
			'habitat=cave&wild=true',
		);
	});

	test('the two types do not mix', () => {
		assert.equal(parseLink('/creature/tx/austin'), null);
		assert.deepEqual(parseLink('/property/tx/austin?element[]=fire', TYPES).filter, {});
		// `caves` is a creature word only: for property it is not a place or a status
		assert.equal(parseLink('/property/tx/austin/caves', TYPES)?.filter.habitat, undefined);
	});

	test('reference links take the same geos', () => {
		const address = toAddressGeo({
			street: '1 Main St',
			city: 'Austin',
			state: 'TX',
			zip: '78701',
			lat: 30.2672,
			lng: -97.7431,
		});
		const links = getReferenceLinks(
			{ ...address, miles: 2, poiId: 'p1' },
			FILTER,
			'creature',
			TYPES,
		);
		assert.deepEqual(
			links.map((link) => parseLink(link.href, TYPES).filter),
			// no `poi` field in this type: the id is not written
			[FILTER, FILTER, FILTER],
		);
		assert.deepEqual(
			links.slice(1).map((link) => link.href.split('?')[0]),
			['/creature/tx/78701', '/creature/tx/austin'],
		);
	});
});
