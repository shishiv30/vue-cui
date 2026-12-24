/** API-03: cookie flags, regenerate, destroy, no sessions for bots. A local server on a free port. */
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import express from 'express';
import config from '../server/config.ts';
import session, { destroySession, isBot, regenerateSession } from '../server/middleware/session.ts';

const BROWSER =
	'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Safari/537.36';
const BOT = 'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)';

async function start(t, mode) {
	const { mode: oldMode, sessionSecret } = config;
	Object.assign(config, { mode, sessionSecret: 'test-only' });
	const app = express();
	app.set('env', mode);
	session(app);
	Object.assign(config, { mode: oldMode, sessionSecret });
	app.get('/login', async (req, res) => {
		const oldId = await regenerateSession(req);
		res.json({ oldId, id: req.sessionID, ...req.session, cookie: undefined });
	});
	app.get('/logout', async (req, res) => {
		await destroySession(req, res);
		res.json({ session: !!req.session });
	});
	app.use((req, res) => res.json({ id: req.sessionID, ...req.session, cookie: undefined }));
	const server = app.listen(0);
	await new Promise((resolve) => server.once('listening', resolve));
	t.after(() => server.close());
	return (path, headers = {}) =>
		new Promise((resolve, reject) => {
			const { port } = server.address();
			const all = { 'User-Agent': BROWSER, Host: `localhost:${port}`, ...headers };
			http
				.get({ port, path, headers: all }, (res) => {
					let text = '';
					res.on('data', (chunk) => (text += chunk));
					res.on('end', () => {
						const set = res.headers['set-cookie']?.[0] || '';
						resolve({ body: JSON.parse(text), set, cookie: set.split(';')[0] });
					});
				})
				.on('error', reject);
		});
}

const HTTPS = { Host: 'www.example.com', 'X-Forwarded-Proto': 'https' };

describe('cookie flags', () => {
	test('development: httpOnly and lax, not secure', async (t) => {
		const get = await start(t, 'development');
		const { set } = await get('/');
		assert.match(set, /HttpOnly/);
		assert.match(set, /SameSite=Lax/);
		assert.doesNotMatch(set, /Secure/);
	});

	for (const mode of ['production', 'stage']) {
		test(`${mode}: secure behind https; no cookie over plain http`, async (t) => {
			const get = await start(t, mode);
			assert.match((await get('/', HTTPS)).set, /Secure/);
			assert.equal((await get('/', { Host: 'www.example.com' })).set, '');
		});

		test(`${mode}: a local http build keeps its session, also over login`, async (t) => {
			const get = await start(t, mode);
			const first = await get('/a');
			assert.doesNotMatch(first.set, /Secure/);
			const login = await get('/login', { Cookie: first.cookie });
			assert.equal(login.body.oldId, first.body.id);
			const next = await get('/b', { Cookie: login.cookie });
			assert.equal(next.body.id, login.body.id);
		});
	}
});

test('regenerate changes the id, keeps the landing, drops the rest', async (t) => {
	const get = await start(t, 'development');
	const first = await get('/landing?x=1');
	const login = await get('/login', { Cookie: first.cookie });
	assert.notEqual(login.body.id, first.body.id);
	assert.equal(login.body.landingUrl, first.body.landingUrl);
	assert.equal(login.body.landingPage, '/landing');
	// The old id is gone from the store.
	assert.notEqual((await get('/', { Cookie: first.cookie })).body.id, first.body.id);
});

test('an API call is not a landing page', async (t) => {
	const get = await start(t, 'development');
	const api = await get('/api/geo/locate?lat=1');
	assert.equal(api.body.landingUrl, undefined);
	const page = await get('/property', { Cookie: api.cookie });
	assert.equal(page.body.landingPage, '/property');
});

test('destroy removes the session and clears the cookie', async (t) => {
	const get = await start(t, 'development');
	const first = await get('/');
	const out = await get('/logout', { Cookie: first.cookie });
	assert.equal(out.body.session, false);
	assert.match(out.set, /^connect\.sid=;/);
	assert.notEqual((await get('/', { Cookie: first.cookie })).body.id, first.body.id);
});

test('bots get no session and no cookie, and the request still works', async (t) => {
	const get = await start(t, 'development');
	for (const agent of [BOT, 'curl/8.4.0', '']) {
		const res = await get('/', { 'User-Agent': agent });
		assert.equal(res.set, '', agent);
		assert.deepEqual(res.body, {});
	}
	assert.equal((await get('/logout', { 'User-Agent': BOT })).body.session, false);
	await assert.rejects(regenerateSession({}), /No session/);
});

test('in-app browsers are not bots', () => {
	for (const agent of [
		BROWSER,
		'Mozilla/5.0 (iPhone) AppleWebKit/605.1.15 Mobile/15E148 [Pinterest/iOS]',
		'Mozilla/5.0 (Linux; Android 13; CUBOT) AppleWebKit/537.36 Chrome/140.0 Mobile Safari/537.36',
	]) {
		assert.equal(isBot({ headers: { 'user-agent': agent } }), false, agent);
	}
});
