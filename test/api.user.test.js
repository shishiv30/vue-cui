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
const USER = {
	authenticated: true,
	userId: 'u-7731',
	firstName: 'Zelda',
	email: EMAIL,
	activated: true,
};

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
		assert.deepEqual(asked[0].body, { name: EMAIL, email: EMAIL, password: PASSWORD });
		noPrivate();
	});

	test('wrong password and outage differ; no user is signed in', async () => {
		for (const [reply, status, code] of [
			[401, 401, 'wrong_login'],
			[{ authenticated: false }, 401, 'wrong_login'],
			[{ authenticated: false, googleConnected: true }, 409, 'use_google'],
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
		const { authenticated, ...unmarked } = USER;
		for (const [reply, status] of [
			[unmarked, 503],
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

		upstream({ authenticated: true, baseUserInfo: USER });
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
		upstream({ authenticated: true, baseUserInfo: { ...USER, email: 'other@example.com' } });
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

	test('reset: token and password; change has no upstream yet', async () => {
		const call = browser();
		const done = await call('password/reset', { token: TOKEN, password: PASSWORD });
		assert.equal(done.status, 200);
		assert.equal(asked[0].path, `/tokens/${TOKEN}/password`);
		assert.equal(
			(await call('password/reset', { token: '../../x', password: PASSWORD })).status,
			400,
		);
		await login(call);
		const change = { oldPassword: PASSWORD, password: `${PASSWORD}x` };
		assert.equal((await call('password/change', change)).status, 503);
		noPrivate();
	});
});

describe('signed-in calls', () => {
	test('signed out: 401, nothing asked; a bad origin: 403', async () => {
		const call = browser();
		for (const [path, body] of [
			['profile/get'],
			['profile/save', { firstName: 'A' }],
			['password/change', { oldPassword: PASSWORD, password: PASSWORD }],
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
		upstream({ ...USER, lastName: 'Marsh', phone: '5125550147' });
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

	test('favorites: list, add, remove with the session user', async () => {
		const call = browser();
		await login(call);
		upstream([{ propertyId: 'p-1' }, { nothing: true }]);
		const list = await call('favorite/list');
		assert.deepEqual(list.body, { items: [{ propertyId: 'p-1', listing: null }] });
		await call('favorite/add', { propertyId: 'p-2' });
		await call('favorite/remove', { propertyId: 'p-2' });
		assert.deepEqual(
			asked.map((item) => [item.method, item.body?.userId]),
			[
				['GET', undefined],
				['POST', 'u-7731'],
				['PUT', 'u-7731'],
			],
		);
		assert.equal((await call('favorite/add', { propertyId: 'p', userId: 'x' })).status, 400);
		upstream('not a list');
		assert.equal((await call('favorite/list')).status, 503);
		noPrivate();
	});

	test('page state: favorite ids once the list was read, never signed out', async () => {
		const call = browser();
		assert.deepEqual((await call('page')).body, { title: 'T' });
		await login(call);
		upstream([{ propertyId: 'p-1' }]);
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
		upstream(Array.from({ length: 501 }, (_, i) => ({ propertyId: `p-${i}` })));
		await call('favorite/list');
		assert.equal('favoriteIds' in (await call('page')).body, false);
		await call('logout', {});
		assert.deepEqual((await call('page')).body, { title: 'T' });
	});

	test('saved search: criteria from our link, our paths only', async () => {
		const call = browser();
		await login(call);
		upstream({ id: 's-9' });
		const link = '/property/tx/austin/sold?price=100000_500000&sort=price';
		const saved = await call('search/save', { name: 'Mine', url: link });
		assert.deepEqual(saved.body, { searchId: 's-9' });
		const [{ body }] = asked;
		assert.equal(body.searchName, 'Sold: Mine');
		assert.equal(body.url.startsWith('/property/tx/austin/sold'), true);
		assert.equal(body.savedSearchCriteria.minPrice, 100000);
		assert.equal(body.savedSearchCriteria.sortColumn, undefined);
		assert.equal(body.savedSearchCriteria.pageIndex, 1);

		for (const url of ['//evil.test/property/tx', 'https://evil.test/property/tx', '/\\evil']) {
			assert.equal((await call('search/save', { name: 'x', url })).status, 400, url);
		}
		upstream([{ id: 's-9', searchName: 'Mine', url: 'https://evil.test/x' }]);
		const list = await call('search/list');
		assert.deepEqual(list.body.items, [{ searchId: 's-9', name: 'Mine', url: null }]);
		await call('search/remove', { searchId: 's-9' });
		assert.equal(asked.at(-1).method, 'DELETE');
	});
});
