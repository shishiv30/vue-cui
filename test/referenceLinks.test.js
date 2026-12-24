import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { getReferenceLinks } from '../helpers/referenceLinks.ts';
import { getCanvasLinks } from '../helpers/canvasLinks.ts';
import { toAddressGeo } from '../helpers/geo.ts';
import { parseLink } from '../helpers/searchLink.ts';

const AUSTIN = { name: 'Austin', state: 'TX', path: 'tx/austin', type: 'city' };
const hrefs = (geo, filter) => getReferenceLinks(geo, filter).map((link) => link.href);

describe('getReferenceLinks', () => {
	test('a place links to its search with the filter', () => {
		assert.deepEqual(hrefs(AUSTIN, { bed: { min: 3 }, propertyStatus: 'sold' }), [
			'/property/tx/austin/sold?bed=3_',
		]);
		assert.deepEqual(hrefs(null), []);
	});

	test('a point links to the box around it and pins a POI', () => {
		const [href] = hrefs({ lat: 30.2672, lng: -97.7431, miles: 3, poiId: 'p1' });
		const search = parseLink(href);
		assert.ok(search.roam);
		assert.ok(search.box.sw.lat < 30.2672 && search.box.ne.lat > 30.2672);
		assert.deepEqual(search.filter.poi, ['p1']);
	});

	test('an address goes up to its zip and city, never into the link', () => {
		const geo = toAddressGeo({
			street: '1 Main St',
			city: 'Austin',
			state: 'TX',
			zip: '78701',
			lat: 30.2672,
			lng: -97.7431,
		});
		assert.deepEqual(hrefs(geo), ['/property/tx/78701', '/property/tx/austin']);
		const around = hrefs({ ...geo, miles: 1 });
		assert.equal(around.length, 3);
		assert.match(around[0], /^\/property\/search\?/);
	});

	test('a school keeps its own link first', () => {
		const school = {
			type: 'school',
			state: 'TX',
			city: 'Austin',
			zipcode: '78701',
			path: 'tx/austin/11_school',
		};
		assert.deepEqual(hrefs(school), [
			'/property/tx/austin/11_school',
			'/property/tx/78701',
			'/property/tx/austin',
		]);
	});
});

test('getCanvasLinks: filter, POI, school and radius links of one answer', () => {
	const chip = (id, dimension) => ({ id, label: id, start: 0, dimension });
	const links = getCanvasLinks({
		parsed: {
			chips: [
				chip('beds', { type: 'filter', filter: { bed: { min: 3 } } }),
				chip('school', { type: 'school' }),
				chip('radius', { type: 'radius', miles: 2 }),
			],
		},
		found: [{ chip: { id: 'c1' }, geo: { ...AUSTIN, lat: 30.2672, lng: -97.7431 } }],
		schools: new Map([['tx/austin', [{ id: '11', city: 'Austin', state: 'TX', name: 'Elsa' }]]]),
		pois: new Map([['tx/austin', [{ id: 'p1', name: 'Gym', lat: 30.3, lng: -97.7, miles: 1 }]]]),
		isTyped: true,
	});
	assert.equal(links.replyLinks.geoHref.get('tx/austin'), '/property/tx/austin?bed=3_');
	assert.equal(links.replyLinks.schoolHref, '/property/tx/austin/11_school?bed=3_');
	assert.match(links.replyLinks.poiHref, /^\/property\/search\?.*poi.*bed=3_/);
	assert.deepEqual(
		links.nodes.map((node) => node.id),
		['link:tx/austin:beds', 'school:tx/austin:11', 'poi:tx/austin:p1', 'radius:tx/austin'],
	);
});
