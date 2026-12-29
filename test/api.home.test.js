/**
 * `/api/home/*` (APP-07): our API. The adapter is stubbed and the session user is injected; the
 * homeowner upstream is not connected.
 */
import { after, afterEach, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import config from '../server/config.ts';
import { ok } from '../helpers/types/result.ts';

const USER = 'user-7731';
const ID = '00000000-0000-4000-8000-000000000001';
const HOME = {
	propertyId: ID,
	address: '1 Private Lane',
	value: { value: 428000, low: 401100, high: 455000, date: '2026-09-28T00:00:00.000Z' },
	equity: 128000,
	loans: [],
};
const LOAN = {
	id: 'loan-1',
	balance: 300000,
	rate: 6.5,
	years: 30,
	startDate: '2024-02-29',
	monthlyPayment: null,
};
const PRIVATE = /user-7731|Private Lane|428000|128000|300000|00000000-0000/;
const POSTS = [
	['claim', { propertyId: ID }],
	['remove', { propertyId: ID }],
	['save', { propertyId: ID, loans: [LOAN] }],
];

const realConsole = { ...console };
const logs = [];
let soa;
let createHomeRouter;
let real;
let server;
let base;
let asked;
let user;

before(async () => {
	for (const name of ['log', 'info', 'warn', 'error']) {
		console[name] = (...args) => logs.push(args.map(String).join(' '));
	}
	({ soa } = await import('../server/soa/index.js'));
	({ createHomeRouter } = await import('../server/routes/api.home.ts'));
	real = soa.homeowner;
	await listen();
});

after(() => {
	server.close();
	soa.homeowner = real;
	Object.assign(console, realConsole);
});

afterEach(() => {
	soa.homeowner = real;
	logs.length = 0;
});

/** A fresh router: its own rate counters. */
async function listen() {
	server?.close();
	const app = express();
	app.use((req, _res, next) => {
		req.session = user ? { user: { id: user, firstName: 'Ann' } } : {};
		next();
	});
	app.use('/api/home', createHomeRouter());
	server = app.listen(0);
	await new Promise((resolve) => server.once('listening', resolve));
	base = `http://127.0.0.1:${server.address().port}/api/home/`;
}

function stub() {
	asked = [];
	const record =
		(name) =>
		async (...args) => {
			asked.push([name, ...args]);
			return ok([HOME]);
		};
	soa.homeowner = Object.fromEntries(Object.keys(real).map((name) => [name, record(name)]));
}

async function call(path, body, { origin = config.postOrigins[0] } = {}) {
	const post = body !== undefined && {
		method: 'POST',
		headers: { Origin: origin, 'Content-Type': 'application/json' },
		body: JSON.stringify(body),
	};
	const response = await fetch(`${base}${path}`, post || {});
	return { response, body: await response.json() };
}

describe('/api/home', () => {
	test('list, claim, remove, save: the session user, private answers', async () => {
		user = USER;
		stub();
		for (const [path, body] of [['list'], ...POSTS]) {
			const answer = await call(path, body);
			assert.equal(answer.response.status, 200, path);
			assert.deepEqual(answer.body, { homes: [HOME] });
			assert.equal(answer.response.headers.get('cache-control'), 'private, no-store');
		}
		assert.deepEqual(asked, [
			['searchHomesByUserId', USER],
			['claimHome', USER, ID],
			['removeHome', USER, ID],
			['saveHomeLoans', USER, ID, [LOAN]],
		]);
		assert.doesNotMatch(logs.join('\n'), PRIVATE);
	});

	test('signed out: 401, the adapter is not asked', async () => {
		user = null;
		stub();
		for (const [path, body] of [['list'], ...POSTS]) {
			const answer = await call(path, body);
			assert.equal(answer.response.status, 401, path);
			assert.equal(answer.body.error.code, 'login_required');
			assert.equal(answer.response.headers.get('cache-control'), 'private, no-store');
		}
		assert.deepEqual(asked, []);
	});

	test('invalid input, a client user id included, never reaches the adapter', async () => {
		user = USER;
		await listen();
		stub();
		const save = (loan) => ['save', { propertyId: ID, loans: [loan] }];
		for (const [path, body] of [
			['claim', {}],
			['claim', []],
			['claim', { propertyId: 'a/b' }],
			['claim', { propertyId: ID, userId: 'other' }],
			['remove', { propertyId: ID, loans: [] }],
			['save', { propertyId: ID }],
			['save', { propertyId: ID, loans: Array(6).fill(LOAN) }],
			save(null),
			save({ userId: 'other' }),
			save({ balance: -1 }),
			save({ balance: '300000' }),
			save({ rate: 101 }),
			save({ years: 0 }),
			save({ startDate: '2026-02-30' }),
			save({ id: 'a/b' }),
		]) {
			const answer = await call(path, body);
			assert.equal(answer.response.status, 400, `${path} ${JSON.stringify(body)}`);
			assert.equal(answer.body.error.code, 'invalid_input');
		}
		assert.deepEqual(asked, []);
	});

	test('a bad origin is refused', async () => {
		user = USER;
		stub();
		const { response } = await call('claim', POSTS[0][1], { origin: 'https://evil.example' });
		assert.equal(response.status, 403);
		assert.deepEqual(asked, []);
	});

	test('not connected yet: unavailable, and nothing private logged', async () => {
		user = USER;
		await listen();
		for (const [path, body] of [['list'], ...POSTS]) {
			const answer = await call(path, body);
			assert.equal(answer.response.status, 503, path);
			assert.equal(answer.body.error.code, 'unavailable');
		}
		assert.doesNotMatch(logs.join('\n'), PRIVATE);
	});

	test('more than 30 calls a minute from one address: too_many', async () => {
		user = USER;
		await listen();
		stub();
		for (const [path, body] of [['list'], ['claim', POSTS[0][1]]]) {
			for (let i = 0; i < 30; i++) await call(path, body);
			assert.equal((await call(path, body)).response.status, 429, path);
		}
	});
});
