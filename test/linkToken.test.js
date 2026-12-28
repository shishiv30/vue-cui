/** A one-time `?token=` of an email link never reaches logs, the session or the rendered page. */
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import http from 'node:http';
import express from 'express';
import config from '../server/config.ts';
import linkToken from '../server/middleware/linkToken.ts';
import session from '../server/middleware/session.ts';

const TOKEN = 'tok1-secret-abc';
let server;

before(async () => {
	config.sessionSecret ||= 'test-only';
	const app = express();
	app.use(linkToken);
	session(app);
	app.use((req, res) => {
		res.json({
			url: req.url,
			originalUrl: req.originalUrl,
			query: req.query,
			session: req.session,
		});
	});
	server = app.listen(0);
	await new Promise((resolve) => server.once('listening', resolve));
});
after(() => server.close());

const AGENT = { 'User-Agent': 'Mozilla/5.0 Chrome/140.0 Safari/537.36' };

/** The path goes on the wire as written; redirects are not followed. */
const get = (path) =>
	new Promise((resolve, reject) => {
		const { port } = server.address();
		http
			.get({ port, path, headers: AGENT }, (res) => {
				let text = '';
				res.on('data', (chunk) => (text += chunk));
				res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, text }));
			})
			.on('error', reject);
	});

test('one 302 moves the values into the hash; private, no referrer, no session', async () => {
	for (const name of ['token', 'reset', 'active']) {
		const { status, headers } = await get(`/property?a=1&${name}=${TOKEN}`);
		assert.equal(status, 302);
		assert.equal(headers.location, `/property?a=1#${name}=${TOKEN}`);
		assert.equal(headers['cache-control'], 'private, no-store');
		assert.equal(headers['referrer-policy'], 'no-referrer');
		assert.equal(headers['set-cookie'], undefined);
	}
});

test('the other query values of `/` stay', async () => {
	const { headers } = await get(`/?utm_source=swu&token=${TOKEN}&beds=3`);
	assert.equal(headers.location, `/?utm_source=swu&beds=3#token=${TOKEN}`);
});

test('`returnUrl` moves with them, and stays in the query without them', async () => {
	const { headers } = await get(`/?active=${TOKEN}&returnUrl=%2Fproperty%3Fa%3D1`);
	const [path, hash] = headers.location.split('#');
	assert.equal(path, '/');
	assert.equal(new URLSearchParams(hash).get('returnUrl'), '/property?a=1');
	assert.equal((await get('/?returnUrl=%2Fx')).status, 200);
});

test('mail link paths rename `token` and redirect to `/`', async () => {
	const names = { '/activate_account': 'active', '/set_password': 'reset' };
	for (const [base, name] of Object.entries(names)) {
		for (const path of [base, `${base}/`]) {
			const { status, headers } = await get(
				`${path}?token=${TOKEN}&utm_source=swu&returnUrl=%2Fproperty`,
			);
			assert.equal(status, 302, path);
			assert.equal(
				headers.location,
				`/?utm_source=swu#${name}=${TOKEN}&returnUrl=%2Fproperty`,
				path,
			);
			assert.doesNotMatch(headers.location, /token=/);
			assert.equal(headers['cache-control'], 'private, no-store');
			assert.equal(headers['referrer-policy'], 'no-referrer');
			assert.equal((await get(`${path}?utm_source=swu`)).status, 200, path);
		}
	}
});

test('the redirect never leaves this site', async () => {
	for (const path of ['//evil.com', '///evil.com', '/\\evil.com', 'http://evil.com//evil.com']) {
		const { headers } = await get(`${path}?token=${TOKEN}`);
		assert.match(headers.location, /^\/(?![/\\])/, path);
		assert.equal(new URL(headers.location, 'http://here.test').host, 'here.test', path);
	}
});

test('`/api` is left alone', async () => {
	const { status, text } = await get(`/api/x?token=${TOKEN}`);
	assert.equal(status, 200);
	assert.deepEqual(JSON.parse(text).query, { token: TOKEN });
});

test('the app mounts it before the session', () => {
	const source = readFileSync(new URL('../server/index.ts', import.meta.url), 'utf8');
	assert.ok(source.indexOf('app.use(linkToken)') < source.indexOf('session(app)'));
});
