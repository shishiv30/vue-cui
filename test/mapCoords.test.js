import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { mapCoordsQuery, parseMapCoords } from '../helpers/url.js';
import { getFilterByQuery } from '../helpers/filter.js';
import { getSearchHousePayload, toSoaFilter } from '../server/soa/listing/map.js';
import propertyConfig from '../server/controllers/property.js';

const QUERY = { ne: '30.4200,-97.6800', sw: '30.1800,-97.9200', zoom: '12' };

describe('map coords query', () => {
	test('parse', () => {
		assert.deepEqual(parseMapCoords(QUERY), {
			ne: { lat: 30.42, lng: -97.68 },
			sw: { lat: 30.18, lng: -97.92 },
			zoom: 12,
		});
	});

	test('invalid or partial → null', () => {
		assert.equal(parseMapCoords({}), null);
		assert.equal(parseMapCoords({ ...QUERY, zoom: 'x' }), null);
		assert.equal(parseMapCoords({ ...QUERY, sw: undefined }), null);
		assert.equal(parseMapCoords({ ...QUERY, ne: '91,0' }), null);
		assert.equal(parseMapCoords({ ...QUERY, ne: '30.1,-97.9', sw: '30.2,-97.9' }), null);
		assert.equal(parseMapCoords({ ...QUERY, ne: 'a,b' }), null);
	});

	test('build rounds to 4 decimals', () => {
		assert.deepEqual(
			mapCoordsQuery({ ne: { lat: 30.123456, lng: -97.1 }, sw: { lat: 30, lng: -97.5 } }, 11.6),
			{ ne: '30.1235,-97.1000', sw: '30.0000,-97.5000', zoom: '12' },
		);
	});
});

describe('map search payload', () => {
	test('filter has SOA bounds', () => {
		const filter = getFilterByQuery(QUERY);
		assert.equal(filter.box.ne.lat, 30.42);
		assert.equal(filter.box.ne.lng, -97.68);
		assert.equal(filter.box.sw.lat, 30.18);
		assert.equal(filter.box.sw.lng, -97.92);
		assert.equal(getFilterByQuery({}).box, undefined);
	});

	test('with a geo: isHomeRoam false', () => {
		const body = getSearchHousePayload(
			{ city: 'Austin', state: 'TX', type: 'city' },
			toSoaFilter(getFilterByQuery(QUERY)),
		);
		assert.equal(body.isHomeRoam, false);
		assert.equal(body.input, 'Austin TX');
		assert.equal(body.maxLat, 30.42);
	});

	test('without a geo: isHomeRoam true', () => {
		const body = getSearchHousePayload(null, toSoaFilter(getFilterByQuery(QUERY)));
		assert.equal(body.isHomeRoam, true);
		assert.equal(body.input, '');
		assert.equal(body.minLng, -97.92);
	});

	test('no bounds: no isHomeRoam', () => {
		const body = getSearchHousePayload(
			{ city: 'Austin', state: 'TX', type: 'city' },
			getFilterByQuery({}),
		);
		assert.equal('isHomeRoam' in body, false);
	});
});

describe('search without a geo', () => {
	test('coords: no ip geo, bounds filter kept', () => {
		const payload = propertyConfig.beforeGet({ query: { ...QUERY }, ip: '8.8.8.8' }, {});
		assert.equal(payload.geo, undefined);
		assert.equal(payload.filter.box.ne.lat, 30.42);
	});
});

describe('noindex', () => {
	test('robots only with a map viewport', async () => {
		const plain = await propertyConfig.get({ geo: undefined, prId: undefined });
		assert.equal(plain.data.robots, null);
		const realFetch = globalThis.fetch;
		let sent = null;
		globalThis.fetch = async (_url, init) => {
			sent = init?.body ? JSON.parse(init.body) : null;
			return new Response(JSON.stringify({ listings: [], totalCount: 0 }), {
				status: 200,
				headers: { 'content-type': 'application/json' },
			});
		};
		const { default: soaConfig } = await import('../server/soa/config.js');
		const domain = soaConfig.propertyApiDomain;
		soaConfig.propertyApiDomain = 'http://soa.test';
		try {
			const roam = await propertyConfig.get({
				signedIn: true,
				geo: undefined,
				prId: undefined,
				filter: getFilterByQuery(QUERY),
			});
			assert.equal(roam.data.robots, 'noindex');
			assert.equal(sent?.isHomeRoam, true);
			assert.deepEqual(roam.data.groups, []);
		} finally {
			globalThis.fetch = realFetch;
			soaConfig.propertyApiDomain = domain;
		}
	});
});
