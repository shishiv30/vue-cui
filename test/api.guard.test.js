/** API-02: the POST guard. A local server on a free port. */
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import express from 'express';
import config from '../server/config.ts';
import { createLimiter, guard } from '../server/middleware/guard.ts';
import { runWithSoaLogs } from '../server/utils/requestLog.ts';

const ORIGIN = config.postOrigins[0];
const app = express();
app.use((_req, _res, next) => runWithSoaLogs(() => next()));
const echo = (req, res) => res.json(req.body);
app.post('/open', guard({ maxBody: '100b' }), echo);
app.post('/limited', guard({ rate: { max: 2 } }), echo);
app.post('/other', guard({ rate: { max: 2 } }), echo);
let server;

before(async () => {
	server = app.listen(0);
	await new Promise((resolve) => server.once('listening', resolve));
});
after(() => server.close());

function post(path, { body = '{}', headers = {} } = {}) {
	const { port } = server.address();
	const all = { Origin: ORIGIN, 'Content-Type': 'application/json', ...headers };
	Object.keys(all).forEach((name) => all[name] === undefined && delete all[name]);
	return new Promise((resolve, reject) => {
		http
			.request({ port, path, method: 'POST', headers: all }, (res) => {
				let text = '';
				res.on('data', (chunk) => (text += chunk));
				res.on('end', () => resolve({ status: res.statusCode, body: JSON.parse(text) }));
			})
			.on('error', reject)
			.end(body);
	});
}

test('an allowed origin with JSON passes; logs never hold the body', async (t) => {
	const lines = [];
	t.mock.method(console, 'log', (line) => lines.push(line));
	const body = JSON.stringify({ password: 'hunter2' });
	const headers = { 'Content-Type': 'application/json; charset=utf-8' };
	assert.deepEqual((await post('/open', { body, headers })).body, { password: 'hunter2' });
	await post('/open', { body, headers: { Origin: 'https://evil.example' } });
	await post('/open', { body: '{"password":"hunter2"' });
	assert.equal(lines.join('').includes('hunter2'), false);
});

test('bad or missing origin is refused, also when the Host header agrees with it', async () => {
	for (const headers of [
		{ Origin: 'https://evil.example' },
		{ Origin: undefined },
		{ Origin: 'null' },
		{ Origin: `${ORIGIN}.evil.example` },
		{ Origin: 'http://evil.example', Host: 'evil.example' },
	]) {
		const res = await post('/open', { headers });
		assert.equal(res.status, 403, JSON.stringify(headers));
		assert.equal(res.body.error.code, 'not_allowed');
	}
});

test('wrong content type, broken JSON and a large body are invalid_input', async () => {
	for (const request of [
		{ headers: { 'Content-Type': 'text/plain' } },
		{ headers: { 'Content-Type': undefined } },
		{ headers: { 'Content-Type': 'application/jsonp' } },
		{ body: '{' },
		{ body: JSON.stringify({ a: 'x'.repeat(200) }) },
	]) {
		const res = await post('/open', request);
		assert.equal(res.status, 400, JSON.stringify(request));
		assert.equal(res.body.error.code, 'invalid_input');
		assert.match(res.body.error.requestId, /^[0-9a-f-]{36}$/);
	}
});

test('over the limit is 429, counted per route', async () => {
	assert.equal((await post('/limited')).status, 200);
	assert.equal((await post('/limited')).status, 200);
	const res = await post('/limited');
	assert.equal(res.status, 429);
	assert.equal(res.body.error.code, 'too_many');
	assert.equal((await post('/other')).status, 200);
});

test('limiter: per key, new window, bounded memory', () => {
	const limited = createLimiter({ max: 1, windowMs: 100, maxKeys: 2 });
	assert.equal(limited('a', 0), false);
	assert.equal(limited('a', 1), true);
	assert.equal(limited('b', 2), false);
	assert.equal(limited('a', 100), false);
	// Full: the oldest window (b) is dropped, a is still counted.
	assert.equal(limited('c', 101), false);
	assert.equal(limited('a', 102), true);
	assert.equal(limited('b', 101), false);
});
