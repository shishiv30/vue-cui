/** GEO-04: `GET /api/geo/locate`. The user's point never reaches a log or the session. */
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import config from '../server/config.ts';
import session from '../server/middleware/session.ts';
import apiRouter from '../server/routes/api.ts';
import { runWithSoaLogs } from '../server/utils/requestLog.ts';
import { initialGeoData } from '../data/index.js';

const BROWSER = 'Mozilla/5.0 Chrome/140.0 Safari/537.36';
let server;
let cookie = '';

before(async () => {
	await initialGeoData();
	config.sessionSecret ||= 'test-only';
	const app = express();
	session(app);
	app.use((_req, _res, next) => runWithSoaLogs(next));
	app.use('/api', apiRouter);
	app.get('/inspect', (req, res) => res.json(req.session));
	server = app.listen(0);
	await new Promise((resolve) => server.once('listening', resolve));
});
after(() => server.close());

async function get(path) {
	const res = await fetch(`http://localhost:${server.address().port}${path}`, {
		headers: { 'User-Agent': BROWSER, ...(cookie && { Cookie: cookie }) },
	});
	cookie ||= res.headers.get('set-cookie')?.split(';')[0] || '';
	return { status: res.status, headers: res.headers, body: await res.json() };
}

test('a point gives its places; nothing keeps the point', async (t) => {
	const lines = [];
	for (const name of ['log', 'info', 'warn', 'error']) {
		t.mock.method(console, name, (...args) => lines.push(args.join(' ')));
	}
	const res = await get('/api/geo/locate?lat=30.267153&lng=-97.743057');
	assert.equal(res.status, 200);
	assert.equal(res.headers.get('cache-control'), 'no-store');
	assert.equal(res.body.city.path, 'tx/austin');
	assert.equal(typeof res.body.exact, 'boolean');
	assert.ok(res.body.best.path);
	const stored = JSON.stringify((await get('/inspect')).body);
	for (const text of [...lines, stored]) assert.doesNotMatch(text, /30\.26|97\.74/);
});

test('bad input is 400, off the map is 404', async () => {
	for (const query of ['', '?lat=abc&lng=1', '?lat=30']) {
		const res = await get(`/api/geo/locate${query}`);
		assert.equal(res.status, 400);
		assert.equal(res.body.error.code, 'invalid_input');
	}
	const off = await get('/api/geo/locate?lat=0&lng=0');
	assert.equal(off.status, 404);
	assert.equal(off.body.error.code, 'not_found');
});
