/** ACC-03 and the server half of ACC-02: me, logout, first paint. The session user is injected. */
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import express from 'express';
import config from '../server/config.ts';
import session from '../server/middleware/session.ts';
import account from '../server/routes/api.account.ts';
import { headerData, withPageUser } from '../server/page/header.ts';
import { isCode, isPassword } from '../helpers/validate.ts';

const BROWSER = 'Mozilla/5.0 Chrome/140.0 Safari/537.36';
let server;

before(async () => {
	config.sessionSecret ||= 'test-only';
	const app = express();
	session(app);
	app.get('/inject', (req, res) => {
		req.session.user = { id: 7, firstName: 'Ann', email: 'ann@example.com' };
		res.json({});
	});
	app.get('/page', (req, res) => {
		const state = { title: 'T', header: headerData() };
		const painted = withPageUser(req, res, state);
		res.json({ painted, same: painted === state });
	});
	app.use('/api', account);
	server = app.listen(0);
	await new Promise((resolve) => server.once('listening', resolve));
});
after(() => server.close());

function call(path, { cookie, post, origin = config.postOrigins[0] } = {}) {
	const headers = { 'User-Agent': BROWSER };
	if (cookie) headers.Cookie = cookie;
	if (post) Object.assign(headers, { Origin: origin, 'Content-Type': 'application/json' });
	return new Promise((resolve, reject) => {
		const options = {
			port: server.address().port,
			path,
			method: post ? 'POST' : 'GET',
			headers,
		};
		http
			.request(options, (res) => {
				let text = '';
				res.on('data', (chunk) => (text += chunk));
				res.on('end', () =>
					resolve({
						status: res.statusCode,
						text,
						body: JSON.parse(text),
						cache: res.headers['cache-control'],
						cookie: res.headers['set-cookie']?.[0].split(';')[0] || cookie,
					}),
				);
			})
			.on('error', reject)
			.end(post ? '{}' : undefined);
	});
}

test('anonymous: me is null and pages are untouched', async () => {
	const me = await call('/api/me');
	assert.deepEqual(me.body, { user: null });
	assert.equal(me.cache, 'private, no-store');
	const page = await call('/page');
	assert.equal(page.body.same, true);
	assert.equal(page.cache, undefined);
});

test('signed in: first name only, private page; logout ends it', async () => {
	const { cookie } = await call('/inject');
	const me = await call('/api/me', { cookie });
	assert.deepEqual(me.body, { user: { firstName: 'Ann' } });

	const page = await call('/page', { cookie });
	assert.equal(page.cache, 'private, no-store');
	assert.deepEqual(page.body.painted.user, { firstName: 'Ann' });
	assert.deepEqual(page.body.painted.header.user, { firstName: 'Ann' });
	assert.equal(page.text.includes('ann@example.com'), false);

	const evil = await call('/api/logout', { cookie, post: true, origin: 'https://evil.example' });
	assert.equal(evil.status, 403);
	const out = await call('/api/logout', { cookie, post: true });
	assert.deepEqual(out.body, { ok: true });
	assert.deepEqual((await call('/api/me', { cookie })).body, { user: null });
});

test('password and code rules', () => {
	assert.equal(isPassword('1234567'), false);
	assert.equal(isPassword('12345678'), true);
	assert.equal(isCode('123456'), true);
	for (const value of ['12345', '1234567', '12345a', ' 123456']) {
		assert.equal(isCode(value), false, value);
	}
});
