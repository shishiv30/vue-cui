/** WF-03: the workflow store and `/api/workflow/*`. A local server on a free port. */
import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import express from 'express';
import config from '../server/config.ts';
import session, { regenerateSession } from '../server/middleware/session.ts';
import { createWorkflowRouter } from '../server/routes/api.workflow.ts';
import { createWorkflowStore } from '../server/utils/workflowStore.ts';
import { runWithSoaLogs } from '../server/utils/requestLog.ts';
import { startState } from '../helpers/workflow.ts';
import { fail, ok } from '../helpers/types/result.ts';

const definition = {
	id: 'demo',
	version: 1,
	start: 'a',
	steps: {
		a: { title: 'A', comp: 'X', next: 'b' },
		b: { title: 'B', comp: 'X', next: 'c' },
		c: { title: 'C', comp: 'X' },
	},
};
const BROWSER = 'Mozilla/5.0 Chrome/140.0 Safari/537.36';
const fresh = (over = {}) => ({ ...startState(definition, 'run-1'), ...over });
const store = createWorkflowStore();
let server;

before(async () => {
	config.sessionSecret ||= 'test-only';
	const app = express();
	session(app);
	app.use((_req, _res, next) => runWithSoaLogs(() => next()));
	app.use(
		'/api/workflow',
		createWorkflowRouter({ load: (id) => (id === 'demo' ? definition : undefined), store }),
	);
	app.get('/login', async (req, res) => {
		const oldId = await regenerateSession(req);
		store.move(oldId, req.sessionID);
		res.json({});
	});
	server = app.listen(0);
	await new Promise((resolve) => server.once('listening', resolve));
});
after(() => server.close());

function call(path, { body, cookie, agent = BROWSER, headers = {} } = {}) {
	const all = { 'User-Agent': agent, ...headers };
	if (cookie) all.Cookie = cookie;
	if (body) {
		Object.assign(all, { Origin: config.postOrigins[0], 'Content-Type': 'application/json' });
		Object.assign(all, headers);
	}
	return new Promise((resolve, reject) => {
		const options = {
			port: server.address().port,
			path,
			method: body ? 'POST' : 'GET',
			headers: all,
		};
		http
			.request(options, (res) => {
				let text = '';
				res.on('data', (chunk) => (text += chunk));
				res.on('end', () =>
					resolve({
						status: res.statusCode,
						body: JSON.parse(text),
						cache: res.headers['cache-control'],
						cookie: res.headers['set-cookie']?.[0].split(';')[0] || cookie,
					}),
				);
			})
			.on('error', reject)
			.end(body && JSON.stringify(body));
	});
}

const get = (cookie, id = 'demo') => call(`/api/workflow/get?id=${id}`, { cookie });
const save = (cookie, state, extra = {}) =>
	call('/api/workflow/save', { cookie, body: { id: 'demo', state }, ...extra });
const visit = async () => (await get()).cookie;

describe('routes', () => {
	test('get, save, clear; no-store; login keeps the state', async (t) => {
		const lines = [];
		t.mock.method(console, 'log', (line) => lines.push(line));
		const first = await get();
		assert.deepEqual(first.body, { state: null });
		assert.equal(first.cache, 'no-store');
		const { cookie } = first;

		const state = fresh({ answers: { a: 'secret street 1' } });
		const saved = await save(cookie, state);
		assert.deepEqual(saved.body, { revision: 1 });
		assert.equal(saved.cache, 'no-store');
		assert.deepEqual((await get(cookie)).body, { state: { ...state, revision: 1 } });
		// Another browser sees nothing.
		assert.deepEqual((await get(await visit())).body, { state: null });

		const login = await call('/login', { cookie });
		assert.notEqual(login.cookie, cookie);
		assert.equal((await get(login.cookie)).body.state.revision, 1);
		assert.deepEqual((await get(cookie)).body, { state: null });

		const cleared = await call('/api/workflow/clear', {
			cookie: login.cookie,
			body: { id: 'demo' },
		});
		assert.deepEqual(cleared.body, { ok: true });
		assert.deepEqual((await get(login.cookie)).body, { state: null });
		assert.equal(lines.join('').includes('secret street'), false);
	});

	test('stale revision is 409; of two saves at once exactly one wins', async () => {
		const cookie = await visit();
		const answers = await Promise.all([save(cookie, fresh()), save(cookie, fresh())]);
		assert.deepEqual(answers.map((res) => res.status).sort(), [200, 409]);
		assert.equal((await save(cookie, fresh())).body.error.code, 'conflict');
		assert.deepEqual((await save(cookie, fresh({ revision: 1 }))).body, { revision: 2 });
		assert.equal((await save(cookie, fresh({ revision: 9 }))).status, 409);
	});

	test('lock never goes down within one run; a new run starts over', async () => {
		const cookie = await visit();
		const sent = { path: ['a', 'b'], step: 'b', lock: 1 };
		assert.equal((await save(cookie, fresh(sent))).status, 200);
		assert.equal((await save(cookie, fresh({ ...sent, lock: 0, revision: 1 }))).status, 409);
		const next = { runId: 'run-2', revision: 1 };
		assert.equal((await save(cookie, fresh(next))).status, 200);
	});

	test('unknown workflow, unknown step, wrong shape and too large', async () => {
		const cookie = await visit();
		for (const id of ['nope', '..%2Fdemo', '']) {
			assert.equal((await get(cookie, id)).status, 404, id);
		}
		const unknown = await call('/api/workflow/save', {
			cookie,
			body: { id: 'nope', state: fresh() },
		});
		assert.equal(unknown.body.error.code, 'not_found');
		for (const state of [
			undefined,
			'x',
			fresh({ step: 'z' }),
			fresh({ step: 'b' }),
			fresh({ path: ['a', 'z'] }),
			fresh({ path: ['b'], step: 'b' }),
			fresh({ path: ['a', 'a'] }),
			fresh({ answers: { z: 1 } }),
			JSON.parse(JSON.stringify(fresh()).replace('"answers":{}', '"answers":{"__proto__":1}')),
			fresh({ answers: [] }),
			fresh({ extra: 1 }),
			fresh({ done: undefined }),
			fresh({ lock: 5 }),
			fresh({ revision: -1 }),
			fresh({ runId: 'a b' }),
			fresh({ id: 'other' }),
			fresh({ answers: { a: 'x'.repeat(17_000) } }),
			fresh({ answers: { a: 'x'.repeat(30_000) } }),
		]) {
			const res = await save(cookie, state);
			assert.equal(res.status, 400, JSON.stringify(state)?.slice(0, 120));
			assert.equal(res.body.error.code, 'invalid_input');
		}
		const extra = await call('/api/workflow/save', {
			cookie,
			body: { id: 'demo', state: fresh(), userId: 1 },
		});
		assert.equal(extra.status, 400);
	});

	test('bots read empty and cannot save; a bad origin is refused', async () => {
		const agent = 'Googlebot/2.1';
		const read = await call('/api/workflow/get?id=demo', { agent });
		assert.deepEqual(read.body, { state: null });
		const write = await save(undefined, fresh(), { agent });
		assert.equal(write.status, 403);
		assert.equal(write.body.error.code, 'not_allowed');
		const evil = await save(await visit(), fresh(), {
			headers: { Origin: 'https://evil.example' },
		});
		assert.equal(evil.status, 403);
	});
});

describe('store', () => {
	const state = (over) => fresh(over);

	test('expires a day after the last save', () => {
		let time = 0;
		const small = createWorkflowStore({ ttlMs: 100, now: () => time });
		small.save('s', state());
		time = 99;
		assert.equal(small.get('s', 'demo').revision, 1);
		time = 100;
		assert.equal(small.get('s', 'demo'), null);
	});

	test('count, total size and state size are capped; oldest goes first', () => {
		const size = JSON.stringify(state({ revision: 1 })).length;
		for (const limits of [{ maxEntries: 2 }, { maxTotalSize: size * 2 }]) {
			const small = createWorkflowStore(limits);
			for (const id of ['1', '2', '3']) small.save(id, state());
			assert.equal(small.get('1', 'demo'), null, JSON.stringify(limits));
			assert.ok(small.get('2', 'demo') && small.get('3', 'demo'));
		}
		const tiny = createWorkflowStore({ maxStateSize: size - 1 });
		assert.equal(tiny.save('s', state()).error.code, 'invalid_input');
	});

	test('runOnce: concurrent repeats send once; success is remembered', async () => {
		const { runOnce } = createWorkflowStore();
		let sent = 0;
		const send = async () => ok(++sent);
		const both = await Promise.all([runOnce('r', 'b', send), runOnce('r', 'b', send)]);
		assert.deepEqual(both, [ok(1), ok(1)]);
		assert.deepEqual(await runOnce('r', 'b', send, { again: true }), ok(1));
		assert.deepEqual(await runOnce('r2', 'b', send), ok(2));
	});

	test('runOnce: a clear failure retries; an unknown outcome needs `again`', async () => {
		const { runOnce } = createWorkflowStore();
		await runOnce('r', 'b', async () => fail('invalid_input'));
		assert.deepEqual(await runOnce('r', 'b', async () => ok(1)), ok(1));
		for (const [run, first] of [
			['t', () => Promise.reject(new Error('timeout'))],
			['u', async () => fail('unavailable')],
			['v', async () => fail('server_error')],
		]) {
			const lost = await runOnce(run, 'b', first);
			assert.equal(lost.ok, false);
			assert.deepEqual(await runOnce(run, 'b', async () => ok(1)), lost);
			assert.deepEqual(await runOnce(run, 'b', async () => ok(2), { again: true }), ok(2));
		}
	});
});
