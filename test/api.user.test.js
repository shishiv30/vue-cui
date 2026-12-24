/**
 * Account routes over the user service (ACC-02 to ACC-07, ACC-10, ACC-11). The upstream is
 * stubbed with the recorded, not verified, shapes: nothing real is ever called.
 */
import { after, afterEach, before, beforeEach, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import express from 'express';
import config from '../server/config.ts';
import session from '../server/middleware/session.ts';
import { withPageUser } from '../server/page/header.ts';

const USERS = 'http://users.test';
const BROWSER = 'Mozilla/5.0 Chrome/140.0 Safari/537.36';
const EMAIL = 'zelda@example.com';
const PASSWORD = 'correct-horse-9';
const TOKEN = 'tok1-abcdefgh';
const PRIVATE = /zelda@|correct-horse|tok1-abc|5125550147|\b246810\b|u-7731/i;
/** `UserView` and `UserAuthenticationView` of the API definition. */
const VIEW = { id: 'u-7731', firstName: 'Zelda', email: EMAIL, activated: true };
const USER = { authenticated: true, baseUserInfo: VIEW };
const WAITING = { authenticated: true, baseUserInfo: { ...VIEW, activated: false } };

const realFetch = global.fetch;
const realConsole = { ...console };
const logs = [];
let soaConfig;
let savedDomain;
let routers;
let server;
let asked;
let answer;

before(async () => {
	for (const name of ['log', 'info', 'warn', 'error']) {
		console[name] = (...args) => logs.push(args.map(String).join(' '));
	}
	config.sessionSecret ||= 'test-only';
	({ default: soaConfig } = await import('../server/soa/config.js'));
	routers = [
		(await import('../server/routes/api.account.ts')).createAccountRouter,
		(await import('../server/routes/api.saved.ts')).createSavedRouter,
	];
	savedDomain = soaConfig.userApiDomain;
	soaConfig.userApiDomain = USERS;
});

after(() => {
	server.close();
	soaConfig.userApiDomain = savedDomain;
	Object.assign(console, realConsole);
	global.fetch = realFetch;
});

/** A fresh app: its own sessions and rate counters. */
beforeEach(async () => {
	server?.close();
	const app = express();
	session(app);
	app.get('/api/page', (req, res) => res.json(withPageUser(req, res, { title: 'T' })));
	for (const create of routers) app.use('/api', create());
	server = app.listen(0);
	await new Promise((resolve) => server.once('listening', resolve));
	upstream(USER);
});

afterEach(() => {
	logs.length = 0;
});

/** `reply`: a body, a status, or a function of (method, path). */
function upstream(reply) {
	asked = [];
	answer = reply;
	global.fetch = async (url, init) => {
		const path = String(url).slice(USERS.length);
		asked.push({ method: init.method, path, body: init.body && JSON.parse(init.body) });
		const value = typeof answer === 'function' ? answer(init.method, path) : answer;
		if (value instanceof Error) throw value;
		if (typeof value === 'number') return new Response('', { status: value });
		return new Response(JSON.stringify(value));
	};
}

/** A browser: keeps its cookie. */
function browser() {
	let cookie;
	const call = (path, body, origin = config.postOrigins[0]) => {
		const headers = { 'User-Agent': BROWSER };
		if (cookie) headers.Cookie = cookie;
		if (body) Object.assign(headers, { Origin: origin, 'Content-Type': 'application/json' });
		const options = {
			port: server.address().port,
			path: `/api/${path}`,
			method: body ? 'POST' : 'GET',
			headers,
		};
		return new Promise((resolve, reject) => {
			http
				.request(options, (res) => {
					let text = '';
					res.on('data', (chunk) => (text += chunk));
					res.on('end', () => {
						cookie = res.headers['set-cookie']?.[0].split(';')[0] || cookie;
						resolve({
							status: res.statusCode,
							text,
							body: JSON.parse(text),
							cache: res.headers['cache-control'],
						});
					});
				})
				.on('error', reject)
				.end(body ? JSON.stringify(body) : undefined);
		});
	};
	call.cookie = () => cookie;
	return call;
}

const login = (call) => call('login', { email: EMAIL, password: PASSWORD });
const noPrivate = () => assert.doesNotMatch(logs.join('\n'), PRIVATE);

describe('sign in', () => {
	test('login: new session id, first name only, then me', async () => {
		const call = browser();
		await call('me');
		const before = call.cookie();
		const result = await login(call);
		assert.equal(result.status, 200);
		assert.deepEqual(result.body, { user: { firstName: 'Zelda' } });
		assert.equal(result.cache, 'private, no-store');
		assert.notEqual(call.cookie(), before);
		assert.deepEqual((await call('me')).body, { user: { firstName: 'Zelda' } });
		assert.deepEqual(asked[0].body, { email: EMAIL, password: PASSWORD });
		noPrivate();
	});

	test('wrong password and outage differ; no user is signed in', async () => {
		for (const [reply, status, code] of [
			[401, 401, 'wrong_login'],
			[{ authenticated: false }, 401, 'wrong_login'],
			[{ authenticated: false, baseUserInfo: { googleConnected: true } }, 409, 'use_google'],
			[429, 429, 'too_many'],
			[500, 503, 'unavailable'],
			[new Error('timeout'), 503, 'unavailable'],
			[{ odd: true }, 503, 'unavailable'],
		]) {
			upstream(reply);
			const call = browser();
			const result = await login(call);
			assert.equal(result.status, status, code);
			assert.equal(result.body.error.code, code);
			assert.deepEqual((await call('me')).body, { user: null });
		}
		noPrivate();
	});

	test('limit: the eleventh try in a minute', async () => {
		upstream(401);
		const call = browser();
		for (let i = 0; i < 10; i++) await login(call);
		assert.equal((await login(call)).status, 429);
	});

	test('signup signs in; an existing account says so', async () => {
		const form = { email: EMAIL, password: PASSWORD, firstName: 'Zelda', lastName: 'Marsh' };
		upstream((method, path) => (path === '/users' ? VIEW : USER));
		assert.equal((await browser()('signup', form)).status, 200);
		assert.equal(asked[0].body.role, 'NORMAL');
		upstream(409);
		const again = await browser()('signup', form);
		assert.equal(again.body.error.code, 'already_exists');
		noPrivate();
	});

	test('sign-up answer is no proof: the password decides', async () => {
		upstream((method, path) => (path === '/users' ? { userId: 'u-other' } : 401));
		const call = browser();
		const form = { email: EMAIL, password: PASSWORD, firstName: 'Z', lastName: 'M' };
		assert.equal((await call('signup', form)).status, 401);
		assert.deepEqual((await call('me')).body, { user: null });
		assert.deepEqual(
			asked.map((item) => item.path),
			['/users', '/authentication'],
		);
	});

	test('only `authenticated: true` signs in', async () => {
		for (const [reply, status] of [
			[{ baseUserInfo: VIEW }, 503],
			[{ ...USER, authenticated: 'true' }, 503],
			[{ ...USER, authenticated: false }, 401],
			[USER, 200],
		]) {
			upstream(reply);
			logs.length = 0;
			const call = browser();
			assert.equal((await login(call)).status, status);
			assert.equal((await call('me')).body.user === null, status !== 200);
			assert.equal(logs.join('\n').includes('missingField.authenticated'), status === 503);
			noPrivate();
		}
	});

	test('code: only the session that asked, return link from config', async () => {
		const mine = browser();
		await mine('code/send', { channel: 'email', email: EMAIL });
		assert.equal(asked[0].body.returnUri, `${config.appHost}/?token={0}`);
		asked.length = 0;

		const other = browser();
		for (const [path, body] of [
			['code/verify', { channel: 'email', email: EMAIL, code: '246810' }],
			['code/link', { token: TOKEN }],
		]) {
			const refused = await other(path, body);
			assert.equal(refused.body.error.code, 'code_expired', path);
		}
		assert.deepEqual(asked, []);

		upstream(USER);
		const before = mine.cookie();
		assert.equal((await mine('code/link', { token: TOKEN })).status, 200);
		assert.notEqual(mine.cookie(), before);
		noPrivate();
	});

	test('code: wrong code, and a link for another email', async () => {
		const call = browser();
		await call('code/send', { channel: 'phone', email: EMAIL });
		assert.equal(asked[0].path, '/phone/otp');
		upstream({ authenticated: false });
		const wrong = await call('code/verify', { channel: 'phone', email: EMAIL, code: '246810' });
		assert.equal(wrong.body.error.code, 'code_wrong');
		upstream({ authenticated: true, baseUserInfo: { ...VIEW, email: 'other@example.com' } });
		const link = await call('code/link', { token: TOKEN });
		assert.equal(link.body.error.code, 'code_expired');
		assert.deepEqual((await call('me')).body, { user: null });
	});

	test('forgot and send code answer the same for an unknown email', async () => {
		for (const reply of [404, 400]) {
			upstream(reply);
			for (const [path, body] of [
				['password/forgot', { email: EMAIL }],
				['code/send', { channel: 'email', email: EMAIL }],
			]) {
				const result = await browser()(path, body);
				assert.deepEqual([result.status, result.body], [200, { ok: true }]);
			}
		}
		upstream(500);
		assert.equal((await browser()('password/forgot', { email: EMAIL })).status, 503);
		noPrivate();
	});

	test('reset: token and password; `result: false` is a failure', async () => {
		const call = browser();
		upstream({ result: true });
		const done = await call('password/reset', { token: TOKEN, password: PASSWORD });
		assert.equal(done.status, 200);
		assert.equal(asked[0].path, `/tokens/${TOKEN}/password`);
		assert.deepEqual([asked[0].method, asked[0].body], ['PUT', { password: PASSWORD }]);
		upstream({ result: false });
		const old = await call('password/reset', { token: TOKEN, password: PASSWORD });
		assert.equal(old.body.error.code, 'code_expired');
		upstream({ result: true });
		const bad = await call('password/reset', { token: '../../x', password: PASSWORD });
		assert.equal(bad.status, 400);
		assert.deepEqual(asked, []);
		noPrivate();
	});

	test('change password: a mail to the session user, never an address of the client', async () => {
		const call = browser();
		await login(call);
		upstream({ result: true });
		assert.equal((await call('password/change', { email: 'x@y.co' })).status, 400);
		assert.deepEqual((await call('password/change', {})).body, { ok: true });
		assert.deepEqual(asked, [
			{ method: 'PUT', path: '/email/reset-password', body: { email: EMAIL } },
		]);
		upstream({ result: false });
		assert.equal((await call('password/change', {})).status, 503);
		noPrivate();
	});

	test('not sent answers like an unknown email: forgot, code, activation mail', async () => {
		const waiting = browser();
		upstream(WAITING);
		await login(waiting);
		for (const [call, path, body, reply] of [
			[browser(), 'password/forgot', { email: EMAIL }, { result: false }],
			[browser(), 'code/send', { channel: 'email', email: EMAIL }, { sent: false }],
			[browser(), 'code/send', { channel: 'phone', email: EMAIL }, 422],
			[waiting, 'activation/send', {}, { result: false }],
		]) {
			upstream(reply);
			logs.length = 0;
			const result = await call(path, body);
			assert.deepEqual([result.status, result.body], [200, { ok: true }], path);
			assert.equal(logs.join('\n').includes('soa.user.send.refused'), reply !== 422);
			noPrivate();
		}
	});
});

describe('activation', () => {
	const form = { email: EMAIL, password: PASSWORD, firstName: 'Z', lastName: 'M' };

	test('sign-up of an account not activated: the email, no user, no id to the browser', async () => {
		upstream((method, path) =>
			path === '/users' ? { ...VIEW, activated: false } : { result: true },
		);
		const call = browser();
		const made = await call('signup', form);
		assert.equal(made.body.error.code, 'not_activated');
		assert.equal(made.text.includes('u-7731'), false);
		assert.deepEqual(
			asked.map((item) => [item.method, item.path]),
			[
				['POST', '/users'],
				['PUT', '/email/activation'],
			],
		);
		assert.deepEqual(asked[1].body, { id: 'u-7731' });
		assert.deepEqual((await call('me')).body, { user: null });
		assert.deepEqual((await call('activation/send', {})).body, { ok: true });
		assert.deepEqual(asked.at(-1).body, { id: 'u-7731' });
		noPrivate();
	});

	test('login: the id is kept only after a right password', async () => {
		upstream({ ...WAITING, authenticated: false });
		const other = browser();
		assert.equal((await login(other)).body.error.code, 'wrong_login');
		asked.length = 0;
		assert.deepEqual((await other('activation/send', {})).body, { ok: true });
		assert.deepEqual(asked, []);

		upstream(WAITING);
		const call = browser();
		assert.equal((await login(call)).body.error.code, 'not_activated');
		assert.deepEqual((await call('me')).body, { user: null });
		upstream({ result: true });
		await call('activation/send', {});
		assert.deepEqual(asked[0].body, { id: 'u-7731' });
	});

	test('activate: the token only, no password, nobody signed in', async () => {
		upstream({ userId: 'u-7731', isActivated: true });
		const call = browser();
		assert.deepEqual((await call('account/activate', { token: TOKEN })).body, { ok: true });
		assert.deepEqual(asked, [{ method: 'PUT', path: `/tokens/${TOKEN}/activation`, body: {} }]);
		assert.deepEqual((await call('me')).body, { user: null });
		upstream({ isActivated: false });
		const refused = await call('account/activate', { token: TOKEN });
		assert.equal(refused.body.error.code, 'code_expired');
		upstream({ odd: true });
		assert.equal((await call('account/activate', { token: TOKEN })).status, 503);
		noPrivate();
	});

	test('a failed activation offers a new email to a session that waits for one', async () => {
		upstream(WAITING);
		const call = browser();
		await login(call);
		upstream(400);
		const refused = await call('account/activate', { token: TOKEN });
		assert.equal(refused.body.error.code, 'not_activated');
	});

	test('limit: the fourth email in a minute', async () => {
		const call = browser();
		for (let i = 0; i < 3; i++) await call('activation/send', {});
		assert.equal((await call('activation/send', {})).status, 429);
	});
});

describe('signed-in calls', () => {
	test('signed out: 401, nothing asked; a bad origin: 403', async () => {
		const call = browser();
		for (const [path, body] of [
			['profile/get'],
			['profile/save', { firstName: 'A' }],
			['password/change', {}],
			['favorite/list'],
			['favorite/add', { propertyId: 'p-1' }],
			['favorite/remove', { propertyId: 'p-1' }],
			['search/list'],
			['search/save', { name: 'x', url: '/property/tx' }],
			['search/remove', { searchId: 's-1' }],
		]) {
			const result = await call(path, body);
			assert.equal(result.status, 401, path);
			assert.equal(result.cache, 'private, no-store');
		}
		const evil = await call('login', { email: EMAIL, password: PASSWORD }, 'https://evil.test');
		assert.equal(evil.status, 403);
		assert.deepEqual(asked, []);
	});

	test('profile: read, and save with the current values', async () => {
		const call = browser();
		await login(call);
		upstream({ ...VIEW, lastName: 'Marsh', phone: '5125550147' });
		const read = await call('profile/get');
		assert.deepEqual(read.body.profile, {
			firstName: 'Zelda',
			lastName: 'Marsh',
			email: EMAIL,
			phone: '5125550147',
		});
		const save = await call('profile/save', { firstName: 'Zed' });
		assert.equal(save.body.profile.firstName, 'Zed');
		assert.equal(asked.at(-1).body.lastName, 'Marsh');
		assert.deepEqual((await call('me')).body, { user: { firstName: 'Zed' } });
		assert.equal((await call('profile/save', { email: 'x@y.co' })).status, 400);
		assert.equal((await call('profile/save', {})).status, 400);
		noPrivate();
	});

	test('favorites: ids, listings for the first 24, add and remove without a user id', async () => {
		const call = browser();
		await login(call);
		const favorites = Array.from({ length: 30 }, (_, i) => ({
			favoriteId: `f-${i}`,
			propertyId: `p-${i}`,
			propertyType: 'PUBLIC_RECORD',
		}));
		upstream({ favorites, totalCount: 30 });
		const list = await call('favorite/list');
		assert.equal(asked[0].path, `/users/u-7731/favorite/properties?pageLimit=500`);
		assert.equal(list.body.items.length, 30);
		assert.deepEqual(list.body.items[0], { propertyId: 'p-0', listing: null });
		asked.length = 0;
		upstream({ result: true, id: 'f-1' });
		await call('favorite/add', { propertyId: 'p-2' });
		await call('favorite/remove', { propertyId: 'p-2' });
		assert.deepEqual(
			asked.map((item) => [item.method, item.body]),
			[
				['POST', { propertyId: 'p-2', type: 'ADD_RED_HEART' }],
				['PUT', { propertyId: 'p-2', enabled: false }],
			],
		);
		assert.equal((await call('favorite/add', { propertyId: 'p', userId: 'x' })).status, 400);
		upstream({ result: false });
		assert.equal((await call('favorite/add', { propertyId: 'p-3' })).status, 503);
		upstream('not a list');
		assert.equal((await call('favorite/list')).status, 503);
		noPrivate();
	});

	test('favorite listings are loaded by the property service', async () => {
		const { propertyApiDomain } = soaConfig;
		soaConfig.propertyApiDomain = USERS;
		try {
			const call = browser();
			await login(call);
			upstream((method, path) => {
				if (path.startsWith('/users/')) {
					return { favorites: [{ propertyId: 'p-1' }, { propertyId: 'p-2' }] };
				}
				if (path.includes('p-2')) return 500;
				return {
					mlsPublicRecordAssociation: { id: 'p-1' },
					listingStatus: { name: 'ACTIVE' },
					listPrice: 100,
				};
			});
			const { body } = await call('favorite/list');
			assert.equal(body.items[0].listing.propertyId, 'p-1');
			assert.equal(body.items[1].listing, null);
		} finally {
			soaConfig.propertyApiDomain = propertyApiDomain;
		}
	});

	test('page state: favorite ids once the list was read, never signed out', async () => {
		const call = browser();
		assert.deepEqual((await call('page')).body, { title: 'T' });
		await login(call);
		upstream({ favorites: [{ propertyId: 'p-1' }] });
		await call('favorite/add', { propertyId: 'p-0' });
		assert.equal('favoriteIds' in (await call('page')).body, false);
		await call('favorite/list');
		asked.length = 0;
		const page = await call('page');
		assert.deepEqual(page.body.favoriteIds, ['p-1']);
		assert.equal(page.cache, 'private, no-store');
		assert.deepEqual(asked, []);
		await call('favorite/add', { propertyId: 'p-2' });
		await call('favorite/remove', { propertyId: 'p-1' });
		assert.deepEqual((await call('page')).body.favoriteIds, ['p-2']);
		upstream({ favorites: Array.from({ length: 501 }, (_, i) => ({ propertyId: `p-${i}` })) });
		await call('favorite/list');
		assert.equal('favoriteIds' in (await call('page')).body, false);
		await call('logout', {});
		assert.deepEqual((await call('page')).body, { title: 'T' });
	});

	test('saved search: the criteria schema, our paths only', async () => {
		const call = browser();
		await login(call);
		upstream({ userId: 'u-7731', savedSearchId: 's-9' });
		const link =
			'/property/tx/austin/sold?price=100000_500000&bed=2_&propertyType=condo&photo=true&sort=price';
		const saved = await call('search/save', { name: 'Mine', url: link });
		assert.deepEqual(saved.body, { searchId: 's-9' });
		const [{ body }] = asked;
		assert.deepEqual(Object.keys(body).sort(), [
			'checkDuplicate',
			'savedSearchCriteria',
			'searchName',
			'url',
		]);
		assert.equal(body.searchName, 'Sold: Mine');
		assert.equal(body.url.startsWith('/property/tx/austin/sold'), true);
		assert.deepEqual(body.savedSearchCriteria, {
			input: 'austin TX',
			searchType: 'CITY',
			minPrice: 100000,
			maxPrice: 500000,
			minBed: 2,
			hasPhoto: 1,
			propertyTypes: ['CONDO'],
			searchPropertyStatus: 'INACTIVE',
			pageIndex: 1,
			maxCountPerPage: 50,
		});

		for (const url of ['//evil.test/property/tx', 'https://evil.test/property/tx', '/\\evil']) {
			assert.equal((await call('search/save', { name: 'x', url })).status, 400, url);
		}
		upstream({
			totalCount: 1,
			savedSearches: [
				{ searchID: 's-9', id: 'other', searchName: 'Mine', url: 'https://evil.test/x' },
			],
		});
		const list = await call('search/list');
		assert.equal(asked[0].path, '/users/u-7731/saved-searches?page=1&size=50&sort=UPDATE_TIME');
		assert.deepEqual(list.body.items, [{ searchId: 's-9', name: 'Mine', url: null }]);
		upstream({ result: false });
		assert.equal((await call('search/remove', { searchId: 's-9' })).status, 503);
		assert.equal(asked.at(-1).method, 'DELETE');
	});
});
