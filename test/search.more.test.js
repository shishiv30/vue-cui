/**
 * DS-15: below-fold data for geo search pages. Schools mapper, `/more` route order and the
 * loader with stubbed upstreams (no network).
 */
import { afterEach, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import config from '../server/config.js';
import { mapCitySchools } from '../helpers/property.js';
import { getSearchMore } from '../server/controllers/property.js';
import apiRouter from '../server/routes/api.js';
import { getGeoData, initialGeoData } from '../data/index.js';

await initialGeoData();

const realFetch = global.fetch;
const saved = { school: config.schoolApiDomain };

afterEach(() => {
	global.fetch = realFetch;
	config.schoolApiDomain = saved.school;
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

describe('GET /api/property/search/{geoPath}/more', () => {
	test('registered before the search catch-all', () => {
		const paths = apiRouter.stack.map((layer) => String(layer.route?.path ?? ''));
		const more = paths.findIndex((path) => path.includes('\\/more'));
		const search = paths.indexOf('/property/search/:path(*)');
		assert.ok(more >= 0 && search >= 0 && more < search, `more ${more}, search ${search}`);
		const re = apiRouter.stack[more].regexp;
		assert.equal(re.exec('/property/search/tx/austin/more')?.[1], 'tx/austin');
		assert.equal(re.exec('/property/search/tx/austin'), null);
	});

	test('local city id → one schools call; geo not in local data → no call', async () => {
		config.schoolApiDomain = 'https://school.example.com';
		const calls = [];
		global.fetch = async (url) => {
			const u = new URL(String(url));
			calls.push(u.pathname + u.search);
			return new Response('{"totalCount":1,"schools":[{"name":"Oak","rating":8}]}');
		};
		const more = await getSearchMore('tx/pflugerville');
		assert.equal(more.schools.items[0].desc, 'Oak');
		const cityId = getGeoData().city.find((c) => c.path === 'tx/pflugerville').cityId;
		assert.ok(
			calls.includes(
				`/cities/${cityId}/schools/sortable?page=1&size=5&type=PUBLIC&sort=RATING&order=DESC`,
			),
			calls.join(', '),
		);
		const before = calls.length;
		assert.deepEqual(await getSearchMore('tx/nowhere-more'), { schools: null });
		assert.deepEqual(await getSearchMore('tx'), { schools: null });
		assert.equal(calls.length, before, 'junk paths never reach upstream');
	});
});
