/**
 * SOA fetch layer: body parsing, timeout, the `location=` param for nearby searches, geo id lookups.
 * Uses a stubbed global fetch; no network.
 */
import { afterEach, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import config from '../server/soa/config.js';
import { fetchFromSoa, parseSoaText } from '../server/soa/client.js';
import { getSoaLogs, runWithSoaLogs } from '../server/utils/requestLog.js';
import {
	searchNearbyHousesByPoint,
	searchNearbySoldHousesByPoint,
} from '../server/soa/listing/api.js';
import { withLocation } from '../server/soa/listing/map.js';
import {
	searchCenterByGeo,
	getGeoByPath,
	searchGeoIdsByGeo,
	getNearbyCityLinks,
} from '../helpers/geo.js';

const realFetch = global.fetch;
const realTimeout = config.soaTimeout;
const realDomain = config.propertyApiDomain;

afterEach(() => {
	global.fetch = realFetch;
	config.soaTimeout = realTimeout;
	config.propertyApiDomain = realDomain;
});

describe('parseSoaText', () => {
	test('empty body is null', () => {
		assert.equal(parseSoaText(''), null);
		assert.equal(parseSoaText('  '), null);
	});

	test('valid JSON parses unchanged', () => {
		assert.deepEqual(parseSoaText('{"a":"x\\ny"}'), { a: 'x\ny' });
	});

	test('raw control characters inside strings still parse', () => {
		const body = '{"remark":"line one\nline\ttwo\u0001"}';
		assert.deepEqual(parseSoaText(body), { remark: 'line one line two ' });
	});

	test('non-JSON text is returned as is', () => {
		assert.equal(parseSoaText('OK'), 'OK');
	});
});

describe('fetchFromSoa timeout', () => {
	test('a call slower than soaTimeout returns null', async () => {
		config.soaTimeout = 20;
		global.fetch = (_url, init) =>
			new Promise((_resolve, reject) => {
				init.signal.addEventListener('abort', () => reject(init.signal.reason));
			});
		const started = Date.now();
		const result = await fetchFromSoa('https://soa.example.com', 'GET', '/slow');
		assert.equal(result, null);
		assert.ok(Date.now() - started < 1000);
	});
});

describe('curls in page data hide secrets and personal data', () => {
	/** The recorded curl of one call, and what was really sent. */
	const callSoa = (method, path, options, status = 200) =>
		new Promise((resolve, reject) => {
			runWithSoaLogs(async () => {
				try {
					let sent;
					global.fetch = async (url, init) => {
						sent = { url: String(url), body: init.body };
						return new Response('{}', { status });
					};
					await fetchFromSoa('https://soa.example.com', method, path, options);
					resolve({ curl: getSoaLogs().curls[0], sent });
				} catch (error) {
					reject(error);
				}
			});
		});

	test('login body: no email, password or token; the real call is unchanged', async () => {
		const body = {
			user: { email: 'ann@example.com', password: 'pw-secret' },
			accessToken: 'tok-secret',
			page: 1,
		};
		const { curl, sent } = await callSoa('POST', '/login', { body });
		assert.doesNotMatch(curl, /ann@example\.com|pw-secret|tok-secret/);
		assert.match(curl, /\\"page\\":1/);
		assert.deepEqual(JSON.parse(sent.body), body);
	});

	test('query fields and an email in the path', async () => {
		const { curl, sent } = await callSoa('GET', '/users/ann@example.com', {
			query: { phone: '5125550100', login: 'bob@example.com', size: 5 },
		});
		assert.doesNotMatch(curl, /ann|bob|5125550100/);
		assert.match(curl, /size=5/);
		assert.match(sent.url, /ann@example\.com\?phone=5125550100/);
	});

	test('isPrivate: whole body, query values and ids in the path', async () => {
		const { curl, sent } = await callSoa('POST', '/v2/users/8812/notes', {
			isPrivate: true,
			query: { ref: 'abc' },
			body: { note: 'call me' },
		});
		assert.match(
			curl,
			/-d "\*\*\*" "https:\/\/soa\.example\.com\/v2\/users\/\*\*\*\/notes\?ref=\*\*\*"/,
		);
		assert.doesNotMatch(curl, /8812|abc|call me/);
		assert.equal(sent.url, 'https://soa.example.com/v2/users/8812/notes?ref=abc');
	});

	test('a failed private call logs no id', async () => {
		const realError = console.error;
		let logged = '';
		console.error = (...args) => {
			logged += args.map((a) => a?.stack || String(a)).join(' ');
		};
		try {
			await callSoa('GET', '/users/8812', { isPrivate: true }, 500);
		} finally {
			console.error = realError;
		}
		assert.match(logged, /500/);
		assert.doesNotMatch(logged, /8812/);
	});

	test('a public listing curl can still be replayed as is', async () => {
		const { curl } = await callSoa('POST', '/listings/nearbysearch/v2', {
			query: { location: '30.15,-97.72' },
			body: { input: 'Austin, TX', schoolName: 'Elsa England' },
		});
		assert.match(curl, /location=30\.15%2C-97\.72/);
		assert.ok(curl.includes('{\\"input\\":\\"Austin, TX\\",\\"schoolName\\":\\"Elsa England\\"}'));
	});
});

describe('nearby searches send location=lat,lng', () => {
	test('withLocation joins lat and lng', () => {
		assert.deepEqual(withLocation({ lat: 30.15, lng: -97.72, size: 5 }), {
			location: '30.15,-97.72',
			size: 5,
		});
	});

	test('withLocation keeps an explicit location and leaves partial input alone', () => {
		const explicit = { location: '1,2', lat: 3, lng: 4 };
		assert.equal(withLocation(explicit), explicit);
		assert.deepEqual(withLocation({ lat: 1 }), { lat: 1 });
	});

	for (const [name, fn, path] of [
		['for sale', searchNearbyHousesByPoint, '/listings/nearbysearch/v2'],
		['sold', searchNearbySoldHousesByPoint, '/listings/nearbysoldsearch'],
	]) {
		test(`${name} request URL`, async () => {
			config.propertyApiDomain = 'https://property.example.com';
			let called = '';
			global.fetch = async (url) => {
				called = String(url);
				return new Response('[]', { status: 200 });
			};
			await fn({ lat: 30.15, lng: -97.72, size: 5 });
			const url = new URL(called);
			assert.equal(url.pathname, path);
			assert.equal(url.searchParams.get('location'), '30.15,-97.72');
			assert.equal(url.searchParams.get('lat'), null);
			assert.equal(url.searchParams.get('lng'), null);
		});
	}
});

describe('geo ids', () => {
	test('searchGeoIdsByGeo: local data only; city, zip, nbhd; missing → 0', () => {
		const data = {
			city: [
				{
					type: 'city',
					city: 'Austin',
					county: 'Travis County',
					state: 'TX',
					path: 'tx/austin',
					cityId: 1,
					countyId: 2,
				},
			],
			zipcode: [
				{
					type: 'zipcode',
					zipcode: '78744',
					city: 'Austin',
					county: 'Travis County',
					state: 'TX',
					path: 'tx/78744',
					cityId: 1,
					countyId: 2,
				},
			],
			neighborhood: [
				{
					type: 'neighborhood',
					neighborhood: 'Southeast Austin',
					city: 'Austin',
					state: 'TX',
					path: 'tx/austin/southeast-austin_neighborhood',
					cityId: 1,
					nbhdId: 3,
				},
			],
		};
		const city = {
			state: 'TX',
			type: 'city',
			city: 'Austin',
			county: 'Travis County',
			path: 'tx/austin',
		};
		assert.deepEqual(searchGeoIdsByGeo(getGeoByPath('tx/austin'), data), {
			cityId: 1,
			countyId: 2,
			zipcode: 0,
			nbhdId: 0,
			geo: city,
		});
		assert.deepEqual(searchGeoIdsByGeo(getGeoByPath('tx/78744'), data), {
			cityId: 1,
			countyId: 2,
			zipcode: '78744',
			nbhdId: 0,
			geo: {
				state: 'TX',
				type: 'zipcode',
				zipcode: '78744',
				city: 'Austin',
				county: 'Travis County',
				path: 'tx/78744',
			},
		});
		const nbhd = searchGeoIdsByGeo(getGeoByPath('tx/austin/southeast-austin_neighborhood'), data);
		assert.equal(nbhd.nbhdId, 3);
		assert.equal(nbhd.cityId, 1);
		assert.equal(nbhd.countyId, 2, 'county from the city record');
		assert.equal(nbhd.geo.neighborhood, 'Southeast Austin');
		assert.equal(nbhd.geo.path, 'tx/austin/southeast-austin_neighborhood');
		const noNbhd = searchGeoIdsByGeo(getGeoByPath('tx/austin/other_neighborhood'), data);
		assert.deepEqual([noNbhd.cityId, noNbhd.nbhdId], [1, 0], 'falls back to the city');
		assert.equal(
			searchGeoIdsByGeo(getGeoByPath('tx/austin'), {
				...data,
				city: [{ ...data.city[0], cityId: undefined, countyId: undefined }],
			}).cityId,
			0,
		);
	});

	test('getNearbyCityLinks: geo + radius, closest first, no self, no duplicate names', () => {
		const city = (name, lat, lng) => ({
			type: 'city',
			city: name,
			state: 'TX',
			lat: String(lat),
			lng: String(lng),
			path: `tx/${name.toLowerCase().replace(/ /g, '-')}`,
		});
		const cities = [
			city('Austin', 30.3, -97.75),
			city('Pflugerville', 30.45, -97.6),
			city('Round Rock', 30.52, -97.67),
			city('Round Rock', 30.53, -97.68),
			city('Houston', 29.76, -95.37),
			{ city: 'No Point', state: 'TX', path: 'tx/no-point' },
		];
		const center = cities[0];
		assert.deepEqual(getNearbyCityLinks(center, cities, '/property'), [
			{ href: '/property/tx/pflugerville', text: 'Pflugerville' },
			{ href: '/property/tx/round-rock', text: 'Round Rock' },
		]);
		assert.equal(getNearbyCityLinks(center, cities, '/property', { max: 1 }).length, 1);
		assert.deepEqual(getNearbyCityLinks(null, cities, '/property'), []);
	});

	test('searchCenterByGeo: zip page → zip record, city / nbhd page → city record', () => {
		const data = {
			city: [{ city: 'Austin', state: 'TX', path: 'tx/austin', lat: '30.3', lng: '-97.75' }],
			zipcode: [{ zipcode: '78744', city: 'Austin', state: 'TX', path: 'tx/78744' }],
		};
		assert.equal(searchCenterByGeo(getGeoByPath('tx/78744'), data).path, 'tx/78744');
		assert.equal(searchCenterByGeo(getGeoByPath('tx/austin'), data).path, 'tx/austin');
		assert.equal(
			searchCenterByGeo(getGeoByPath('tx/austin/southeast-austin_neighborhood'), data).path,
			'tx/austin',
		);
		assert.equal(searchCenterByGeo(getGeoByPath('tx/travis_county'), data), null);
		assert.equal(searchCenterByGeo(getGeoByPath('tx/nowhere'), data), null);
	});

	test('state / county / unknown / no geo / no data → null', () => {
		const data = { city: [], zipcode: [], neighborhood: [] };
		assert.equal(searchGeoIdsByGeo(null, data), null);
		assert.equal(searchGeoIdsByGeo(getGeoByPath('tx'), data), null);
		assert.equal(searchGeoIdsByGeo(getGeoByPath('tx/travis_county'), data), null);
		assert.equal(searchGeoIdsByGeo(getGeoByPath('tx/nowhere-town'), data), null);
		assert.equal(searchGeoIdsByGeo(getGeoByPath('tx/austin'), null), null);
	});
});

test('getGeoPlaceName: one place name per geo type', async () => {
	const { getGeoPlaceName } = await import('../helpers/geo.ts');
	assert.equal(getGeoPlaceName({ type: 'state', state: 'TX' }), 'Texas');
	assert.equal(
		getGeoPlaceName({ type: 'county', state: 'TX', county: 'travis' }),
		'Travis County, TX',
	);
	assert.equal(
		getGeoPlaceName({ type: 'county', state: 'TX', county: 'Travis County' }),
		'Travis County, TX',
	);
	assert.equal(
		getGeoPlaceName({ type: 'city', state: 'TX', city: 'round rock' }),
		'Round Rock, TX',
	);
	assert.equal(
		getGeoPlaceName({ type: 'zipcode', state: 'TX', zipcode: '78744', city: 'Austin' }),
		'Austin, TX 78744',
	);
	assert.equal(getGeoPlaceName({ type: 'zipcode', state: 'TX', zipcode: '78744' }), 'TX 78744');
	assert.equal(
		getGeoPlaceName({
			type: 'neighborhood',
			state: 'TX',
			city: 'austin',
			neighborhood: 'southeast austin',
		}),
		'Southeast Austin, Austin, TX',
	);
	assert.equal(getGeoPlaceName(null), '');
});
