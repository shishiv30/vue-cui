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

const login = (call) => call('user/login', { email: EMAIL, password: PASSWORD });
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
		await mine('user/otp/email', { email: EMAIL });
		assert.equal(asked[0].path, '/email/otp');
		assert.equal(asked[0].body.returnUri, `${config.appHost}/?token={0}`);
		asked.length = 0;

		const other = browser();
		for (const [path, body] of [
			['user/otp/email/verify', { email: EMAIL, code: '246810' }],
			['user/otp/phone/verify', { email: EMAIL, code: '246810' }],
		]) {
			const refused = await other(path, body);
			assert.equal(refused.body.error.code, 'code_expired', path);
		}
		assert.deepEqual(asked, []);

		noPrivate();
	});

	test('link: signs in a browser that never asked, with a new session id', async () => {
		const call = browser();
		await call('me');
		const before = call.cookie();
		const done = await call('user/otp/email/link', { token: TOKEN });
		assert.deepEqual(done.body, { user: { firstName: 'Zelda' } });
		assert.equal(asked[0].path, '/email/otp/token/verify');
		assert.ok(call.cookie());
		assert.notEqual(call.cookie(), before);
		assert.deepEqual((await call('me')).body, { user: { firstName: 'Zelda' } });
		noPrivate();
	});

	test('link: a refused token signs nobody in', async () => {
		upstream(401);
		const call = browser();
		const refused = await call('user/otp/email/link', { token: TOKEN });
		assert.equal(refused.body.error.code, 'code_expired');
		assert.deepEqual((await call('me')).body, { user: null });
		noPrivate();
	});

	test('code: each channel has its own routes and signs in', async () => {
		for (const [channel, path] of [
			['email', '/email/otp'],
			['phone', '/phone/otp'],
		]) {
			const call = browser();
			upstream({ sent: true });
			await call(`user/otp/${channel}`, { email: EMAIL });
			assert.equal(asked[0].path, path);
			upstream(USER);
			const done = await call(`user/otp/${channel}/verify`, { email: EMAIL, code: '246810' });
			assert.deepEqual(done.body, { user: { firstName: 'Zelda' } });
			assert.deepEqual(asked, [
				{ method: 'POST', path: `${path}/verify`, body: { email: EMAIL, code: '246810' } },
			]);
		}
		noPrivate();
	});

	test('code: wrong code', async () => {
		const call = browser();
		await call('user/otp/phone', { email: EMAIL });
		upstream({ authenticated: false });
		const wrong = await call('user/otp/phone/verify', { email: EMAIL, code: '246810' });
		assert.equal(wrong.body.error.code, 'code_wrong');
		assert.deepEqual((await call('me')).body, { user: null });
	});

	test('forgot and send code answer the same for an unknown email', async () => {
		for (const reply of [404, 400]) {
			upstream(reply);
			for (const [path, body] of [
				['user/password/forgot', { email: EMAIL }],
				['user/otp/email', { email: EMAIL }],
				['user/otp/phone', { email: EMAIL }],
			]) {
				const result = await browser()(path, body);
				assert.deepEqual([result.status, result.body], [200, { ok: true }]);
			}
		}
		upstream(500);
		assert.equal((await browser()('user/password/forgot', { email: EMAIL })).status, 503);
		noPrivate();
	});

	test('reset: token and password; `result: false` is a failure', async () => {
		const call = browser();
		upstream({ result: true });
		const done = await call('user/password/reset', { token: TOKEN, password: PASSWORD });
		assert.equal(done.status, 200);
		assert.equal(asked[0].path, `/tokens/${TOKEN}/password`);
		assert.deepEqual([asked[0].method, asked[0].body], ['PUT', { password: PASSWORD }]);
		upstream({ result: false });
		const old = await call('user/password/reset', { token: TOKEN, password: PASSWORD });
		assert.equal(old.body.error.code, 'code_expired');
		upstream({ result: true });
		const bad = await call('user/password/reset', { token: '../../x', password: PASSWORD });
		assert.equal(bad.status, 400);
		assert.deepEqual(asked, []);
		noPrivate();
	});

	test('change password: a mail to the session user, never an address of the client', async () => {
		const call = browser();
		await login(call);
		upstream({ result: true });
		assert.equal((await call('user/password/change', { email: 'x@y.co' })).status, 400);
		assert.deepEqual((await call('user/password/change', {})).body, { ok: true });
		assert.deepEqual(asked, [
			{ method: 'PUT', path: '/email/reset-password', body: { email: EMAIL } },
		]);
		upstream({ result: false });
		assert.equal((await call('user/password/change', {})).status, 503);
		noPrivate();
	});

	test('not sent answers like an unknown email: forgot, code, activation mail', async () => {
		const waiting = browser();
		upstream(WAITING);
		await login(waiting);
		for (const [call, path, body, reply] of [
			[browser(), 'user/password/forgot', { email: EMAIL }, { result: false }],
			[browser(), 'user/otp/email', { email: EMAIL }, { sent: false }],
			[browser(), 'user/otp/phone', { email: EMAIL }, 422],
			[waiting, 'user/activation/send', {}, { result: false }],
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

/** `GET /users/email/{email}/info`: a flat `UserView`. */
const account = (more) => ({
	...VIEW,
	role: 'NORMAL',
	activated: true,
	passwordStatus: 'USER_SET',
	phone: '5125550147',
	phoneVerifiedAt: '2026-01-01T00:00:00Z',
	...more,
});
const NEW = { activated: false, passwordStatus: 'SYSTEM_SET', phoneVerifiedAt: null };
const NOBODY = {
	exists: false,
	hasPassword: false,
	emailVerified: false,
	phoneVerified: false,
	phoneLast4: null,
};

describe('email check', () => {
	const ask = (call, email = EMAIL) => call('user/email/check', { email });

	test('each way to sign in; never an id, name or full phone', async () => {
		for (const [more, expected] of [
			[{}, [true, true, true, '0147']],
			[{ passwordStatus: 'SYSTEM_SET' }, [false, true, true, '0147']],
			[{ passwordStatus: 'SYSTEM_SET', activated: false }, [false, false, true, '0147']],
			[{ phoneVerifiedAt: null }, [true, true, false, null]],
			[NEW, [false, false, false, null]],
		]) {
			upstream(account(more));
			const { status, body, text } = await ask(browser());
			const [hasPassword, emailVerified, phoneVerified, phoneLast4] = expected;
			assert.equal(status, 200);
			assert.deepEqual(body, {
				exists: true,
				hasPassword,
				emailVerified,
				phoneVerified,
				phoneLast4,
			});
			assert.doesNotMatch(text, /u-7731|Zelda|5125550147/);
		}
		noPrivate();
	});

	test('the email is one encoded path part', async () => {
		upstream(account({}));
		await ask(browser(), 'a+b/c@example.com');
		assert.deepEqual(asked, [
			{
				method: 'GET',
				path: '/users/email/a%2Bb%2Fc%40example.com/info',
				body: undefined,
			},
		]);
	});

	test('404 and a lead record: no account', async () => {
		for (const reply of [404, account({ role: 'LEAD' })]) {
			upstream(reply);
			assert.deepEqual((await ask(browser())).body, NOBODY);
		}
	});

	test('any other failure is unavailable, never "no account"; the email stays out of logs', async () => {
		for (const reply of [400, 401, 403, 500, new Error('timeout'), { odd: true }]) {
			upstream(reply);
			logs.length = 0;
			const result = await ask(browser());
			assert.equal(result.status, 503);
			assert.equal(result.body.error.code, 'unavailable');
			if (typeof reply === 'number') {
				assert.match(logs.join('\n'), /Error calling SOA API.*\/users\/email\/\*\*\*\/info/s);
			}
			assert.doesNotMatch(logs.join('\n'), /zelda(@|%40)/i);
			noPrivate();
		}
	});

	test('only an account that can only be activated is remembered for the mail', async () => {
		const call = browser();
		const mail = async () => {
			upstream({ result: true });
			await call('user/activation/send', {});
			return asked;
		};
		upstream(account(NEW));
		await ask(call);
		assert.deepEqual((await mail()).at(-1).body, { id: 'u-7731' });
		upstream(account({}));
		await ask(call);
		assert.deepEqual(await mail(), []);
	});

	test('limit: the eleventh try in a minute', async () => {
		upstream(404);
		const call = browser();
		for (let i = 0; i < 10; i++) await ask(call);
		assert.equal((await ask(call)).status, 429);
	});
});

describe('sign-up', () => {
	test('one call with the agreed body; the session may ask for the mail again', async () => {
		upstream({ id: 'u-7731', userType: 'RESEARCHER' });
		const call = browser();
		const made = await call('user/signup', { email: EMAIL });
		assert.deepEqual([made.status, made.body], [200, { ok: true }]);
		assert.deepEqual(asked, [
			{
				method: 'POST',
				path: '/users',
				body: {
					email: EMAIL,
					userByEmail: true,
					needPasswordEmail: true,
					lastName: '',
					role: 'NORMAL',
				},
			},
		]);
		assert.deepEqual((await call('me')).body, { user: null });
		upstream({ result: true });
		await call('user/activation/send', {});
		assert.deepEqual(asked[0].body, { id: 'u-7731' });
		noPrivate();
	});

	test('an existing email, a missing id, and fields we do not take', async () => {
		for (const [reply, status, code] of [
			[400, 409, 'already_exists'],
			[409, 409, 'already_exists'],
			[{ userType: 'RESEARCHER' }, 503, 'unavailable'],
			[500, 503, 'unavailable'],
		]) {
			upstream(reply);
			const result = await browser()('user/signup', { email: EMAIL });
			assert.equal(result.status, status);
			assert.equal(result.body.error.code, code);
		}
		const extra = await browser()('user/signup', { email: EMAIL, password: PASSWORD });
		assert.equal(extra.status, 400);
		noPrivate();
	});
});

describe('activation', () => {
	const body = { token: TOKEN, password: PASSWORD };
	const done = (method, path) => {
		if (path.startsWith('/tokens/')) return { userId: 'u-7731', isActivated: true };
		return path === '/authentication' ? USER : account({});
	};

	test('login: the id is kept only after a right password', async () => {
		upstream({ ...WAITING, authenticated: false });
		const other = browser();
		assert.equal((await login(other)).body.error.code, 'wrong_login');
		asked.length = 0;
		assert.deepEqual((await other('user/activation/send', {})).body, { ok: true });
		assert.deepEqual(asked, []);

		upstream(WAITING);
		const call = browser();
		assert.equal((await login(call)).body.error.code, 'not_activated');
		assert.deepEqual((await call('me')).body, { user: null });
		upstream({ result: true });
		await call('user/activation/send', {});
		assert.deepEqual(asked[0].body, { id: 'u-7731' });
	});

	test('activate: password set, then signed in by a real login', async () => {
		upstream(done);
		const call = browser();
		await call('me');
		const before = call.cookie();
		const result = await call('user/activate', body);
		assert.deepEqual(result.body, { user: { firstName: 'Zelda' } });
		assert.notEqual(call.cookie(), before);
		assert.deepEqual(asked, [
			{ method: 'PUT', path: `/tokens/${TOKEN}/activation`, body: { password: PASSWORD } },
			{ method: 'GET', path: '/users/u-7731/info', body: undefined },
			{ method: 'POST', path: '/authentication', body: { email: EMAIL, password: PASSWORD } },
		]);
		assert.deepEqual((await call('me')).body, { user: { firstName: 'Zelda' } });
		noPrivate();
	});

	test('a failed login or profile read after activation signs nobody in', async () => {
		for (const [at, reply, status] of [
			['/authentication', 401, 401],
			['/authentication', 500, 503],
			['/users/u-7731/info', 500, 503],
		]) {
			upstream((method, path) => (path === at ? reply : done(method, path)));
			const call = browser();
			assert.equal((await call('user/activate', body)).status, status);
			assert.deepEqual((await call('me')).body, { user: null });
		}
		noPrivate();
	});

	test('a dead token, an unknown answer and a short password', async () => {
		for (const [reply, code] of [
			[400, 'code_expired'],
			[{ userId: 'u-7731', isActivated: false }, 'code_expired'],
			[{ isActivated: true }, 'unavailable'],
			[{ odd: true }, 'unavailable'],
		]) {
			upstream(reply);
			const result = await browser()('user/activate', body);
			assert.equal(result.body.error.code, code);
		}
		upstream(done);
		const short = await browser()('user/activate', { token: TOKEN, password: '1234567' });
		assert.equal(short.status, 400);
		assert.deepEqual(asked, []);
		noPrivate();
	});

	test('a failed activation offers a new email to a session that waits for one', async () => {
		upstream(WAITING);
		const call = browser();
		await login(call);
		upstream(400);
		const refused = await call('user/activate', body);
		assert.equal(refused.body.error.code, 'not_activated');
	});

	test('limit: the fourth email in a minute', async () => {
		const call = browser();
		for (let i = 0; i < 3; i++) await call('user/activation/send', {});
		assert.equal((await call('user/activation/send', {})).status, 429);
	});
});

describe('signed-in calls', () => {
	test('signed out: 401, nothing asked; a bad origin: 403', async () => {
		const call = browser();
		for (const [path, body] of [
			['profile/get'],
			['profile/save', { firstName: 'A' }],
			['user/password/change', {}],
			['user/phone', { phone: '5125550147' }],
			['user/phone/verify', { code: '246810' }],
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
		const evil = await call(
			'user/login',
			{ email: EMAIL, password: PASSWORD },
			'https://evil.test',
		);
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
		assert.equal(asked.at(-1).body.phone, '5125550147');
		assert.deepEqual((await call('me')).body, { user: { firstName: 'Zed' } });
		assert.equal((await call('profile/save', { email: 'x@y.co' })).status, 400);
		assert.equal((await call('profile/save', {})).status, 400);
		noPrivate();
	});

	test('phone: only by a texted code, for the session user', async () => {
		const call = browser();
		await login(call);
		upstream({ sent: true });
		assert.deepEqual((await call('user/phone', { phone: '5125550147' })).body, { ok: true });
		assert.deepEqual(asked, [
			{ method: 'POST', path: '/users/u-7731/phone', body: { phone: '5125550147' } },
		]);
		upstream((method) => (method === 'POST' ? { result: true } : account({})));
		const saved = await call('user/phone/verify', { code: '246810' });
		assert.equal(saved.body.profile.phone, '5125550147');
		assert.deepEqual(
			asked.map((item) => [item.method, item.path, item.body]),
			[
				['POST', '/users/u-7731/phone/verify', { code: '246810' }],
				['GET', '/users/u-7731/info', undefined],
			],
		);
		for (const [reply, status] of [
			[400, 400],
			[422, 400],
			[{ result: false }, 400],
			[429, 429],
			[{ odd: true }, 503],
		]) {
			upstream(reply);
			assert.equal((await call('user/phone/verify', { code: '246810' })).status, status);
		}
		upstream(400);
		const bad = await call('user/phone', { phone: '5125550147' });
		assert.equal(bad.body.error.code, 'invalid_input');
		assert.equal((await call('profile/save', { phone: '5125550147' })).status, 400);
		noPrivate();
	});

	test('limit: the fourth text in a minute', async () => {
		const call = browser();
		await login(call);
		upstream({ sent: true });
		for (let i = 0; i < 3; i++) await call('user/phone', { phone: '5125550147' });
		assert.equal((await call('user/phone', { phone: '5125550147' })).status, 429);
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
		await call('user/logout', {});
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
