/**
 * GET /api/value/get (APP-03). The upstreams are stubbed: the shapes are the recorded ones of
 * docs/api/home-value.md with masked values. The ALLOWED listing is made up: every listing
 * sampled upstream had `permitAvm: false`, so no allowed case could be recorded.
 */
import { after, afterEach, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';

const PROPERTY = 'http://property.test';
const AVM = 'http://avm.test';
const ID = '00000000-0000-4000-8000-000000000001';

const VALUE = {
	id: 'xxxxxxxxxxxx',
	valuation: 428000,
	minValuation: 401100,
	maxValuation: 455000,
	valuationDate: '2026-09-28',
};
/** Made up: see above. */
const ALLOWED = { permitAvm: true, mlsPublicRecordAssociation: { id: ID } };
const FORBIDDEN = { permitAvm: false, mlsPublicRecordAssociation: { id: ID } };
const NO_FLAG = { mlsPublicRecordAssociation: { id: ID } };

const realFetch = global.fetch;
const logs = [];
const realConsole = { ...console };
let server;
let base;
let config;
let saved;
let createValueRouter;
let asked;

before(async () => {
	for (const name of ['log', 'info', 'warn', 'error']) {
		console[name] = (...args) => logs.push(args.map(String).join(' '));
	}
	({ default: config } = await import('../server/soa/config.js'));
	({ createValueRouter } = await import('../server/routes/api.value.ts'));
	saved = { ...config };
	Object.assign(config, { propertyApiDomain: PROPERTY, avmApiDomain: AVM });
	await listen();
});

after(() => {
	server.close();
	Object.assign(config, saved);
	Object.assign(console, realConsole);
	global.fetch = realFetch;
});

afterEach(() => {
	logs.length = 0;
});

/** A fresh router: its own rate counter. */
async function listen() {
	server?.close();
	const app = express();
	app.use('/api/value', createValueRouter());
	server = app.listen(0);
	await new Promise((resolve) => server.once('listening', resolve));
	base = `http://127.0.0.1:${server.address().port}/api/value/get`;
}

/** `listing` / `value`: a body, a status, or an Error (network). */
function upstream({ listing, value }) {
	asked = [];
	global.fetch = async (url) => {
		const href = String(url);
		asked.push(href);
		const answer = href.startsWith(AVM) ? value : listing;
		if (answer instanceof Error) throw answer;
		if (typeof answer === 'number') return new Response('', { status: answer });
		return new Response(JSON.stringify(answer));
	};
}

async function get(query = `?propertyId=${ID}`) {
	const response = await realFetch(`${base}${query}`);
	const text = await response.text();
	const everything = [text, JSON.stringify([...response.headers]), ...logs].join('\n');
	return { response, body: JSON.parse(text), everything };
}

const noNumber = (everything) => assert.doesNotMatch(everything, /428000|401100|455000/);

describe('GET /api/value/get', () => {
	test('allowed: estimate, range and date', async () => {
		upstream({ listing: ALLOWED, value: VALUE });
		const { response, body } = await get();
		assert.equal(response.status, 200);
		assert.deepEqual(body, {
			value: 428000,
			low: 401100,
			high: 455000,
			date: '2026-09-28T00:00:00.000Z',
		});
		assert.equal(response.headers.get('cache-control'), 'no-store');
	});

	test("a date with no zone is read in the home's zone, else UTC", async () => {
		await listen();
		for (const [address, valuationDate, expected] of [
			[{ zipCode: '78701' }, '2026-09-28', '2026-09-28T05:00:00.000Z'],
			[{ zipcode: '96813' }, '2026-09-28', '2026-09-28T10:00:00.000Z'],
			[{ zipCode: '00000' }, '2026-09-28', '2026-09-28T00:00:00.000Z'],
			[{ zipCode: '78701' }, '2026-09-28T00:00:00Z', '2026-09-28T00:00:00.000Z'],
		]) {
			upstream({ listing: { ...ALLOWED, address }, value: { ...VALUE, valuationDate } });
			const { body } = await get();
			assert.equal(body.date, expected, JSON.stringify([address, valuationDate]));
		}
	});

	for (const [name, listing] of [
		['forbidden', FORBIDDEN],
		['flag missing', NO_FLAG],
		['flag not a boolean', { ...ALLOWED, permitAvm: 'true' }],
	]) {
		test(`${name}: no value, and the value service is not asked`, async () => {
			upstream({ listing, value: VALUE });
			const { response, body, everything } = await get();
			assert.equal(response.status, 404);
			assert.equal(body.error.code, 'not_found');
			noNumber(everything);
			assert.equal(
				asked.some((url) => url.startsWith(AVM)),
				false,
			);
		});
	}

	test('not found: no listing, no estimate, or a partial one', async () => {
		for (const answers of [
			{ listing: 404, value: VALUE },
			{ listing: ALLOWED, value: 404 },
			{ listing: ALLOWED, value: { ...VALUE, minValuation: 0 } },
		]) {
			upstream(answers);
			const { response, everything } = await get();
			assert.equal(response.status, 404);
			noNumber(everything);
		}
	});

	test('upstream down is unavailable, not "no value"', async () => {
		for (const answers of [
			{ listing: 500, value: VALUE },
			{ listing: new Error('network'), value: VALUE },
			{ listing: ALLOWED, value: 502 },
			{ listing: ALLOWED, value: new Error('timeout') },
		]) {
			upstream(answers);
			const { response, body, everything } = await get();
			assert.equal(response.status, 503);
			assert.equal(body.error.code, 'unavailable');
			noNumber(everything);
		}
	});

	test('a bad id never reaches the upstream', async () => {
		upstream({ listing: ALLOWED, value: VALUE });
		for (const query of ['', '?propertyId=', '?propertyId=a/b', '?propertyId=a&propertyId=b']) {
			const { response, body } = await get(query);
			assert.equal(response.status, 400, query);
			assert.equal(body.error.code, 'invalid_input');
		}
		assert.deepEqual(asked, []);
	});

	test('more than 30 calls a minute from one address: too_many', async () => {
		await listen();
		upstream({ listing: FORBIDDEN, value: VALUE });
		for (let i = 0; i < 30; i++) await get();
		const { response } = await get();
		assert.equal(response.status, 429);
	});
});
