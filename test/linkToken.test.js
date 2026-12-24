/** A one-time `?token=` of an email link never reaches logs, the session or the rendered page. */
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import express from 'express';
import config from '../server/config.ts';
import linkToken, { withLinkQuery } from '../server/middleware/linkToken.ts';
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

test('cut before anything reads the url; private and no referrer', async () => {
	const response = await fetch(`http://127.0.0.1:${server.address().port}/?a=1&token=${TOKEN}`, {
		headers: { 'User-Agent': 'Mozilla/5.0 Chrome/140.0 Safari/537.36' },
	});
	const text = await response.text();
	assert.equal(text.includes(TOKEN), false);
	const body = JSON.parse(text);
	assert.equal(body.originalUrl, '/?a=1');
	assert.deepEqual(body.query, { a: '1' });
	assert.equal(body.session.landingUrl.endsWith('/?a=1'), true);
	assert.equal(response.headers.get('cache-control'), 'private, no-store');
	assert.equal(response.headers.get('referrer-policy'), 'no-referrer');
});

test('`reset` is cut like `token`', async () => {
	const response = await fetch(`http://127.0.0.1:${server.address().port}/?reset=${TOKEN}`, {
		headers: { 'User-Agent': 'Mozilla/5.0 Chrome/140.0 Safari/537.36' },
	});
	const text = await response.text();
	assert.equal(text.includes(TOKEN), false);
	assert.deepEqual(JSON.parse(text).query, {});
	assert.equal(response.headers.get('referrer-policy'), 'no-referrer');
});

test('`active` too, and a server redirect keeps what was cut', async () => {
	const response = await fetch(`http://127.0.0.1:${server.address().port}/?active=${TOKEN}&b=2`, {
		headers: { 'User-Agent': 'Mozilla/5.0 Chrome/140.0 Safari/537.36' },
	});
	const body = await response.json();
	assert.deepEqual(body.query, { b: '2' });
	const res = { locals: { linkQuery: 'active=x1' } };
	assert.equal(withLinkQuery(res, '/property'), '/property?active=x1');
	assert.equal(withLinkQuery(res, '/property?a=1'), '/property?a=1&active=x1');
	assert.equal(withLinkQuery({ locals: {} }, '/property'), '/property');
});

test('the app mounts it before the session, and keeps its referrer policy', () => {
	const source = readFileSync(new URL('../server/index.ts', import.meta.url), 'utf8');
	assert.ok(source.indexOf('app.use(linkToken)') < source.indexOf('session(app)'));
	assert.ok(source.includes("if (!res.getHeader('Referrer-Policy'))"));
});
