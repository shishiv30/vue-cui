/** API-04: the browser helper. A stubbed global fetch. */
import { afterEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { getJson, getResult, postJson } from '../client/src/utils/fetchJson.ts';

const realFetch = global.fetch;
afterEach(() => (global.fetch = realFetch));

const reply = (status, body) => {
	global.fetch = async () => new Response(body, { status });
};

test('postJson sends JSON and returns the data', async () => {
	let sent;
	global.fetch = async (url, init) => {
		sent = { url, ...init };
		return new Response('{"user":1}', { status: 200 });
	};
	assert.deepEqual(await postJson('/api/user/login', { email: 'a' }), {
		ok: true,
		data: { user: 1 },
	});
	assert.equal(sent.method, 'POST');
	assert.equal(sent.headers['Content-Type'], 'application/json');
	assert.equal(sent.body, '{"email":"a"}');
	await postJson('/api/user/logout');
	assert.equal(sent.body, '{}');
});

test('401 and 409 keep the server code and requestId', async () => {
	for (const [status, code] of [
		[401, 'wrong_login'],
		[409, 'conflict'],
	]) {
		reply(status, JSON.stringify({ error: { code, requestId: 'r1' } }));
		assert.deepEqual(await getResult('/api/me'), {
			ok: false,
			error: { code, requestId: 'r1' },
		});
	}
});

test('offline is unavailable', async () => {
	global.fetch = async () => {
		throw new TypeError('fetch failed');
	};
	assert.equal((await postJson('/api/user/login', {})).error.code, 'unavailable');
	assert.equal(await getJson('/api/me'), null);
});

test('answers without our shape', async () => {
	for (const [status, body, code] of [
		[502, '<html>', 'unavailable'],
		[500, '', 'server_error'],
		[404, '<html>', 'not_found'],
		[429, '', 'too_many'],
		[400, '{"error":"invalid feedback"}', 'unavailable'],
		[400, '{"error":{"code":"toString"}}', 'unavailable'],
		[200, '<html>', 'server_error'],
	]) {
		reply(status, body);
		assert.equal((await getResult('/x')).error.code, code, `${status} ${body}`);
	}
	reply(204, null);
	assert.deepEqual(await getResult('/x'), { ok: true, data: undefined });
});
