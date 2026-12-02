/**
 * DS-16: below-fold data for one listing. Mappers, the loader with stubbed upstreams (no
 * network), the route and the store's per-slot loading.
 */
import { afterEach, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { createPinia, setActivePinia } from 'pinia';
import config from '../server/config.js';
import { mapAssignedSchools, mapPlaces } from '../helpers/property.js';
import { getDetailMore } from '../server/controllers/property.js';
import apiRouter from '../server/routes/api.js';
import { usePropertyStore } from '../client/src/store.js';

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
			{ sub: '0.2 mi', title: 'Eating Places', desc: "Beto's Bar" },
		]);
		assert.equal(mapPlaces({ availableCategories: [], places: [] }), null);
	});
});

describe('getDetailMore', () => {
	const listing = {
		id: 'L1',
		mlsPublicRecordAssociation: { id: 'P1' },
		address: {
			city: 'Testville',
			state: 'TX',
			county: 'Test County',
			zipCode: '78745',
			neighborhoodM: 'Old Town',
			cityGeoId: 7,
			countyGeoId: 8,
			neighborhoodMGeoId: 9,
			latitude: 30.2,
			longitude: -97.8,
		},
	};
	const card = (id) => ({
		id: `listing-${id}`,
		mlsPublicRecordAssociation: { id },
		listPrice: 500000,
		listingStatus: { name: 'ACTIVE', displayName: 'Active' },
		address: { ...listing.address, addressInfo: `${id} Main St` },
	});

	function stub(calls, { found = true } = {}) {
		Object.assign(config, {
			propertyApiDomain: 'https://property.example.com',
			schoolApiDomain: 'https://school.example.com',
			poiApiDomain: 'https://poi.example.com',
			marketstatisticsApiDomain: 'https://market.example.com',
		});
		global.fetch = async (url) => {
			const u = new URL(String(url));
			calls.push(`${u.host}${u.pathname}`);
			const json = (body) => new Response(JSON.stringify(body));
			if (u.pathname.endsWith('/properties/P1/primary-listing')) {
				return found ? json(listing) : new Response('{"status":404}', { status: 404 });
			}
			if (u.pathname.includes('nearbysearch')) return json({ listings: [card('P1'), card('P2')] });
			if (u.pathname.includes('nearbysoldsearch')) return json([card('P3')]);
			if (u.pathname.includes('assignedSchools')) return json({ assignedSchools: [] });
			if (u.host.startsWith('poi')) return json({ availableCategories: [], places: [] });
			return json({});
		};
	}

	test('one primary-listing lookup by propertyId, then 5 calls; self dropped; no metadata', async () => {
		const calls = [];
		stub(calls);
		const more = await getDetailMore('P1');
		assert.equal(calls.filter((c) => c.endsWith('/properties/P1/primary-listing')).length, 1);
		assert.ok(
			calls.some((c) => c.includes('/dpp-data3/7/78745/9/8/6')),
			calls.join(', '),
		);
		assert.ok(calls.some((c) => c.includes('/latlng/30.2,-97.8/radius/1/categoryids/2,3,5,6')));
		assert.deepEqual(
			more.forSale.map((item) => item.id),
			['P2'],
		);
		assert.equal(more.sold.length, 1);
		assert.ok(!('metadata' in more.forSale[0]));
		assert.equal(more.schools, null);
		assert.equal(more.places, null);
		assert.equal(more.market, null);
	});

	test('unknown listing → null (route 404)', async () => {
		stub([], { found: false });
		assert.equal(await getDetailMore('P1'), null);
	});

	test('route /property/detail/:prId/more is registered', () => {
		assert.ok(apiRouter.stack.some((layer) => layer.route?.path === '/property/detail/:prId/more'));
	});
});

describe('store loadMore slots', () => {
	test('search and detail load apart; a newer call in a slot wins', async () => {
		setActivePinia(createPinia());
		const store = usePropertyStore();
		const pending = {};
		global.fetch = (url) =>
			new Promise((resolve) => {
				pending[url] = (body) => resolve(new Response(JSON.stringify(body)));
			});
		const first = store.loadMore('/a/more', 'detail');
		const second = store.loadMore('/b/more', 'detail');
		const search = store.loadMore('/s/more');
		pending['/b/more']({ schools: null, sold: [{ id: 'S1' }] });
		pending['/a/more']({ schools: { items: [] } });
		pending['/s/more']({ schools: null });
		await Promise.all([first, second, search]);
		assert.equal(store.moreState.detail, 'loaded');
		assert.deepEqual(store.more.detail.sold, [{ id: 'S1' }]);
		assert.equal(store.moreState.search, 'empty');
		global.fetch = async () => new Response('{}', { status: 500 });
		await store.loadMore('/c/more', 'detail');
		assert.equal(store.moreState.detail, 'error');
	});
});
