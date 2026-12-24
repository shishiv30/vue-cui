/**
 * Below-fold geo sections (`/api/geo-section/:section`): mappers, per-section loaders with
 * stubbed upstreams (no network), the route and the store's per-section loading.
 * Input is geo info only: a local geo path or a point.
 */
import { afterEach, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { createPinia, setActivePinia } from 'pinia';
import config from '../server/soa/config.js';
import { mapAssignedSchools, mapCitySchools } from '../helpers/property.js';
import {
	searchHomesSectionByGeo,
	searchMarketSectionByGeo,
	searchSchoolsSectionByGeo,
} from '../server/controllers/geoSections.js';
import apiRouter from '../server/routes/api.js';
import { geoSectionUrl, usePropertyStore } from '../client/src/store.js';
import { getGeoData, initialGeoData } from '../data/index.js';

await initialGeoData();

const realFetch = global.fetch;
const saved = { ...config };

afterEach(() => {
	global.fetch = realFetch;
	Object.assign(config, saved);
});

describe('detail mappers', () => {
	test('mapAssignedSchools: miles, rating; none → null', () => {
		const list = mapAssignedSchools({
			assignedSchools: [{ schoolName: 'Oak Elementary', rating: 5, level: 'K-5', distance: 0.42 }],
		});
		assert.deepEqual(list.items[0], {
			icon: 'icon-graduation-cap',
			theme: 'major',
			sub: 'K-5 · 0.4 mi',
			title: 'Rating 5/10',
			desc: 'Oak Elementary',
		});
		assert.equal(mapAssignedSchools({ assignedSchools: [] }), null);
	});
});

describe('mapCitySchools', () => {
	test('rated and unrated rows; no schools → null', () => {
		const list = mapCitySchools({
			schools: [
				{ name: ' Oak Elementary ', rating: 9, level: 'PK, K-5', districtName: 'Central ISD' },
				{ name: 'Elm Academy', rating: 0, level: '6-8', externalUrls: [{ url: 'x' }] },
			],
		});
		assert.deepEqual(list.items, [
			{
				icon: 'icon-graduation-cap',
				theme: 'major',
				sub: 'PK, K-5 · Central ISD',
				title: 'Rating 9/10',
				desc: 'Oak Elementary',
			},
			{
				icon: 'icon-graduation-cap',
				theme: '',
				sub: '6-8',
				title: 'Not rated',
				desc: 'Elm Academy',
			},
		]);
		assert.equal(mapCitySchools({ schools: [] }), null);
		assert.equal(mapCitySchools(null), null);
	});
});

const address = {
	city: 'Testville',
	state: 'TX',
	zipCode: '78745',
	latitude: 30.2,
	longitude: -97.8,
};
const card = (id) => ({
	id: `listing-${id}`,
	mlsPublicRecordAssociation: { id },
	listPrice: 500000,
	listingStatus: { name: 'ACTIVE', displayName: 'Active' },
	address: { ...address, addressInfo: `${id} Main St` },
});

function stub(calls) {
	Object.assign(config, {
		propertyApiDomain: 'https://property.example.com',
		marketStatisticsApiDomain: 'https://market.example.com',
	});
	global.fetch = async (url) => {
		const u = new URL(String(url));
		calls.push(u.pathname + u.search);
		const json = (body) => new Response(JSON.stringify(body));
		if (u.pathname.includes('nearbysearch')) return json({ listings: [card('P1'), card('P2')] });
		if (u.pathname.includes('nearbysoldsearch')) return json([card('P3')]);
		return json({});
	};
}

describe('geo sections', () => {
	test('schools: city path → top-rated public schools from the local pack, no upstream', async () => {
		const calls = [];
		stub(calls);
		const schools = await searchSchoolsSectionByGeo({ path: 'tx/pflugerville' });
		assert.ok(schools.items.length > 0);
		assert.ok(schools.items.every((i) => i.title.startsWith('Rating')));
		assert.equal(calls.length, 0);
	});

	test('path without native support → null, the geo point is never used', async () => {
		const calls = [];
		stub(calls);
		assert.equal(await searchSchoolsSectionByGeo({ path: 'tx' }), null);
		assert.equal(await searchHomesSectionByGeo({ path: 'tx/pflugerville' }, 'sale'), null);
		assert.equal(calls.length, 0);
	});

	test('point → nearest public school per level from the local packs, no upstream', async () => {
		const calls = [];
		stub(calls);
		const schools = await searchSchoolsSectionByGeo({ lat: '30.2', lng: '-97.8' });
		assert.deepEqual(
			schools.items.map((i) => i.sub.split(' · ')[0]),
			['elementary', 'middle', 'high'],
		);
		assert.equal(calls.length, 0);
	});

	test('point: homes drop the excluded listing; no metadata', async () => {
		const calls = [];
		stub(calls);
		const forSale = await searchHomesSectionByGeo(
			{ lat: '30.2', lng: '-97.8', exclude: 'P1' },
			'sale',
		);
		assert.deepEqual(
			forSale.map((item) => item.id),
			['P2'],
		);
		assert.ok(!('metadata' in forSale[0]));
		const sold = await searchHomesSectionByGeo({ lat: '30.2', lng: '-97.8' }, 'sold');
		assert.equal(sold.length, 1);
	});

	test('unknown path and no point → null, no upstream call', async () => {
		const calls = [];
		stub(calls);
		assert.equal(await searchSchoolsSectionByGeo({ path: 'tx/nowhere-more' }), null);
		assert.equal(await searchHomesSectionByGeo({}, 'sold'), null);
		assert.equal(await searchMarketSectionByGeo({ path: 'tx' }), null, 'state has no market');
		assert.equal(calls.length, 0);
	});

	test('route /geo-section/:section is registered', () => {
		assert.ok(apiRouter.stack.some((layer) => layer.route?.path === '/geo-section/:section'));
	});
});

describe('store loadGeoSection', () => {
	test('one call per url; a newer url wins; a failure is not remembered (retry)', async () => {
		setActivePinia(createPinia());
		const store = usePropertyStore();
		const pending = {};
		let count = 0;
		global.fetch = (url) => {
			count += 1;
			return new Promise((resolve) => {
				pending[url] = (body) => resolve(new Response(JSON.stringify(body)));
			});
		};
		const a = geoSectionUrl('sold', { lat: 1, lng: 2 });
		const b = geoSectionUrl('sold', { lat: 3, lng: 4, exclude: '' });
		assert.equal(b, '/api/geo-section/sold?lat=3&lng=4');
		const first = store.loadGeoSection('sold', a);
		void store.loadGeoSection('sold', a);
		const second = store.loadGeoSection('sold', b);
		assert.equal(count, 2, 'same url is not fetched twice');
		pending[b]([{ id: 'S1' }]);
		pending[a]([{ id: 'old' }]);
		await Promise.all([first, second]);
		assert.deepEqual(store.geoSections.sold, { url: b, done: true, model: [{ id: 'S1' }] });
		global.fetch = async () => new Response('{}', { status: 500 });
		await store.loadGeoSection('schools', '/x');
		assert.deepEqual(store.geoSections.schools, { url: null, done: true, model: null });
	});
});
