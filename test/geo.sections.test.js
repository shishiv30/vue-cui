/**
 * Below-fold geo sections (`/api/geo-section/:section`): mappers, per-section loaders with
 * stubbed upstreams (no network), the route and the store's per-section loading.
 * Input is geo info only: a local geo path or a point.
 */
import { afterEach, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { createPinia, setActivePinia } from 'pinia';
import config from '../server/config.js';
import { mapAssignedSchools, mapCitySchools, mapPlaces } from '../helpers/property.js';
import {
	getHomesSection,
	getMarketSection,
	getPlacesSection,
	getSchoolsSection,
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

	test('mapPlaces: tabs by displayOrder, closest per name, meters → mi, title case', () => {
		const place = (name, categoryId, distance) => ({
			name,
			categoryId,
			distance,
			poiTypeName: 'EATING PLACES',
		});
		const tabs = mapPlaces(
			{
				availableCategories: [
					{ categoryId: 2, categoryName: 'Restaurants', displayOrder: 30 },
					{ categoryId: 3, categoryName: 'Grocery Stores', displayOrder: 2 },
					{ categoryId: 5, categoryName: 'Parks', displayOrder: 5 },
				],
				places: [
					place("BETO'S BAR", 2, 1609.344),
					place("BETO'S BAR", 2, 400),
					place('SAMPLE MARKET', 3, 800),
				],
			},
			5,
		);
		assert.deepEqual(
			tabs.map((tab) => tab.title),
			['Grocery Stores', 'Restaurants'],
		);
		assert.deepEqual(tabs[1].list.items, [
			{
				sub: '0.2 mi',
				title: 'Eating Places',
				desc: "Beto's Bar",
				icon: 'icon-glass',
				theme: 'major',
			},
		]);
		assert.equal(mapPlaces({ availableCategories: [], places: [] }), null);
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
		schoolApiDomain: 'https://school.example.com',
		poiApiDomain: 'https://poi.example.com',
		marketstatisticsApiDomain: 'https://market.example.com',
	});
	global.fetch = async (url) => {
		const u = new URL(String(url));
		calls.push(u.pathname + u.search);
		const json = (body) => new Response(JSON.stringify(body));
		if (u.pathname.includes('nearbysearch')) return json({ listings: [card('P1'), card('P2')] });
		if (u.pathname.includes('nearbysoldsearch')) return json([card('P3')]);
		if (u.pathname.includes('assignedSchools')) return json({ assignedSchools: [] });
		if (u.pathname.includes('/schools/sortable'))
			return json({ schools: [{ name: 'Oak', rating: 8 }] });
		if (u.host.startsWith('poi')) return json({ availableCategories: [], places: [] });
		return json({});
	};
}

describe('geo sections', () => {
	test('schools: city path → city top schools (native)', async () => {
		const calls = [];
		stub(calls);
		const schools = await getSchoolsSection({ path: 'tx/pflugerville' });
		const cityId = getGeoData().city.find((c) => c.path === 'tx/pflugerville').cityId;
		assert.equal(schools.items[0].desc, 'Oak');
		assert.ok(
			calls.some((c) => c.startsWith(`/cities/${cityId}/schools/sortable`)),
			calls.join(', '),
		);
	});

	test('path without native support → null, the geo point is never used', async () => {
		const calls = [];
		stub(calls);
		assert.equal(await getSchoolsSection({ path: 'tx' }), null);
		assert.equal(await getPlacesSection({ path: 'tx/pflugerville' }), null);
		assert.equal(await getHomesSection({ path: 'tx/pflugerville' }, 'sale'), null);
		assert.equal(calls.length, 0);
	});

	test('point → assigned schools of the point', async () => {
		const calls = [];
		stub(calls);
		await getSchoolsSection({ lat: '30.2', lng: '-97.8' });
		assert.ok(
			calls.some((c) => c.includes('/locations/30.2%2C-97.8/assignedSchools')),
			calls.join(', '),
		);
	});

	test('point: places by lat/lng; homes drop the excluded listing; no metadata', async () => {
		const calls = [];
		stub(calls);
		await getPlacesSection({ lat: '30.2', lng: '-97.8' });
		assert.ok(calls.some((c) => c.includes('/latlng/30.2,-97.8/radius/1/categoryids/2,3,5,6')));
		const forSale = await getHomesSection({ lat: '30.2', lng: '-97.8', exclude: 'P1' }, 'sale');
		assert.deepEqual(
			forSale.map((item) => item.id),
			['P2'],
		);
		assert.ok(!('metadata' in forSale[0]));
		const sold = await getHomesSection({ lat: '30.2', lng: '-97.8' }, 'sold');
		assert.equal(sold.length, 1);
	});

	test('unknown path and no point → null, no upstream call', async () => {
		const calls = [];
		stub(calls);
		assert.equal(await getSchoolsSection({ path: 'tx/nowhere-more' }), null);
		assert.equal(await getPlacesSection({}), null);
		assert.equal(await getHomesSection({}, 'sold'), null);
		assert.equal(await getMarketSection({ path: 'tx' }), null, 'state has no market');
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
