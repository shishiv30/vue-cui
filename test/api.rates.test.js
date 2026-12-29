/** GET /api/rates/get (APP-05): our API. The adapter is stubbed; the upstream is not connected. */
import { after, afterEach, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import { ok } from '../helpers/types/result.ts';

const realConsole = { ...console };
const logs = [];
let soa;
let createRatesRouter;
let real;
let server;
let base;
let asked;

before(async () => {
	for (const name of ['log', 'info', 'warn', 'error']) {
		console[name] = (...args) => logs.push(args.map(String).join(' '));
	}
	({ soa } = await import('../server/soa/index.js'));
	({ createRatesRouter } = await import('../server/routes/api.rates.ts'));
	real = soa.rates;
	await listen();
});

after(() => {
	server.close();
	soa.rates = real;
	Object.assign(console, realConsole);
});

afterEach(() => {
	soa.rates = real;
	logs.length = 0;
});

/** A fresh router: its own rate counter. */
async function listen() {
	server?.close();
	const app = express();
	app.use('/api/rates', createRatesRouter());
	server = app.listen(0);
	await new Promise((resolve) => server.once('listening', resolve));
	base = `http://127.0.0.1:${server.address().port}/api/rates/get`;
}

function stub() {
	asked = [];
	soa.rates = {
		searchRateByState: async (...args) => {
			asked.push(args);
			return ok({ rate: 6.25, date: '2026-12-24T00:00:00.000Z' });
		},
	};
}

async function get(query) {
	const response = await fetch(`${base}${query}`);
	return { response, body: await response.json() };
}

describe('GET /api/rates/get', () => {
	test('rate and date; the state goes upper case', async () => {
		stub();
		const { response, body } = await get('?state=tx&years=30');
		assert.equal(response.status, 200);
		assert.deepEqual(body, { rate: 6.25, date: '2026-12-24T00:00:00.000Z' });
		assert.equal(response.headers.get('cache-control'), 'no-store');
		assert.deepEqual(asked, [['TX', 30]]);
	});

	test('a bad state or term never reaches the adapter', async () => {
		stub();
		for (const query of [
			'',
			'?state=TX',
			'?state=ZZ&years=30',
			'?state=TX&years=25',
			'?state=TX&years=30.0',
			'?state=TX&state=CA&years=30',
		]) {
			const { response, body } = await get(query);
			assert.equal(response.status, 400, query);
			assert.equal(body.error.code, 'invalid_input');
		}
		assert.deepEqual(asked, []);
	});

	test('not connected yet: unavailable', async () => {
		const { response, body } = await get('?state=TX&years=15');
		assert.equal(response.status, 503);
		assert.equal(body.error.code, 'unavailable');
	});

	test('more than 30 calls a minute from one address: too_many', async () => {
		await listen();
		stub();
		for (let i = 0; i < 30; i++) await get('?state=TX&years=30');
		assert.equal((await get('?state=TX&years=30')).response.status, 429);
	});
});
