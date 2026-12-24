/** `POST /api/lead/send` (APP-01). The upstreams are stubbed: nothing real is ever called. */
import { after, afterEach, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import config from '../server/config.ts';
import { searchZipcodeByPath } from '../helpers/geo.ts';

const USERS = 'http://users.test';
const PROPERTY = 'http://property.test';
const PERSON = { name: 'Zelda Quill Marsh', email: 'zelda@example.com', phone: '(512) 555-0147' };
const PRIVATE = /Zelda|Quill|zelda@|555-?0147/i;
const GEO = {
	city: [{ path: 'tx/austin', lat: 30.26, lng: -97.74, zips: ['78799', '78701'] }],
	zipcode: [
		{ path: 'tx/78799', zipcode: '78799', lat: 30.6, lng: -97.9 },
		{ path: 'tx/78701', zipcode: '78701', lat: 30.27, lng: -97.74 },
	],
};

const realFetch = global.fetch;
const realConsole = { ...console };
const logs = [];
let soaConfig;
let saved;
let createLeadRouter;
let server;
let base;
let sent;
let answers;
let keys = 0;

before(async () => {
	for (const name of ['log', 'info', 'warn', 'error']) {
		console[name] = (...args) => logs.push(args.map(String).join(' '));
	}
	({ default: soaConfig } = await import('../server/soa/config.js'));
	({ createLeadRouter } = await import('../server/routes/api.lead.ts'));
	saved = { ...soaConfig };
	Object.assign(soaConfig, { userApiDomain: USERS, propertyApiDomain: PROPERTY });
	await listen();
});

after(() => {
	server.close();
	Object.assign(soaConfig, saved);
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
	app.use((req, _res, next) => {
		req.session = { landingUrl: 'http://localhost/property/tx?token=abc123456789' };
		req.sessionID = req.headers['x-session'] || 'one';
		next();
	});
	app.use('/api/lead', createLeadRouter({ geoData: () => GEO }));
	server = app.listen(0);
	await new Promise((resolve) => server.once('listening', resolve));
	base = `http://127.0.0.1:${server.address().port}/api/lead/send`;
}

/** `lead` / `listing`: a status or a body. */
function upstream({ lead = {}, listing = { address: { zipCode: '78702' } } } = {}) {
	sent = [];
	answers = { lead, listing };
	global.fetch = async (url, init) => {
		const users = String(url).startsWith(USERS);
		if (users) sent.push({ url: String(url), body: JSON.parse(init.body) });
		const answer = users ? answers.lead : answers.listing;
		if (typeof answer === 'number') return new Response('', { status: answer });
		return new Response(JSON.stringify(answer));
	};
}

const form = (more) => ({
	type: 'contact',
	...PERSON,
	geoPath: 'tx/austin',
	key: `key-0000-${++keys}`,
	...more,
});

async function post(body, { session, referer, origin = config.postOrigins[0] } = {}) {
	const response = await realFetch(base, {
		method: 'POST',
		headers: {
			Origin: origin,
			'Content-Type': 'application/json',
			...(session && { 'x-session': session }),
			...(referer && { Referer: referer }),
		},
		body: JSON.stringify(body),
	});
	const text = await response.text();
	return { response, text, body: JSON.parse(text) };
}

const clean = (text) => assert.doesNotMatch([text, ...logs].join('\n'), PRIVATE);

describe('POST /api/lead/send', () => {
	test('the server fills the rest; the nearest zip of a city', async () => {
		await listen();
		upstream();
		const { response, body, text } = await post(form());
		assert.equal(response.status, 200);
		assert.deepEqual(body, { ok: true });
		assert.equal(response.headers.get('cache-control'), 'private, no-store');
		const [{ url, body: lead }] = sent;
		assert.equal(url, `${USERS}/hotleads`);
		assert.deepEqual(
			[lead.firstName, lead.lastName, lead.phone, lead.zipcode, lead.hotLeadType, lead.cta],
			['Zelda', 'Quill Marsh', '5125550147', '78701', 300, 'Contact agent'],
		);
		assert.equal(lead.landingPage, 'http://localhost/property/tx');
		assert.match(lead.consent.context.text, /^PLACEHOLDER/);
		assert.deepEqual(lead.consent.context.purpose, ['real-estate']);
		clean(text);
	});

	test('what is known of the home and the sending page, without queries', async () => {
		await listen();
		const address = { zipCode: '78702', state: 'TX', city: 'Austin', addressInfo: '1 Main St' };
		upstream({ listing: { address } });
		const page = `${config.appHost}/property/tx/austin/detail_p-1`;
		await post(form({ propertyId: 'p-1' }), { referer: `${page}?reset=abc123456789` });
		const lead = sent[0].body;
		assert.deepEqual(
			[lead.state, lead.cityName, lead.address, lead.pageUrl, lead.propertyUrl],
			['TX', 'Austin', '1 Main St', page, page],
		);
		assert.equal('landingUrl' in lead, false);
		await post(form(), { referer: 'https://evil.example/x' });
		assert.equal('pageUrl' in sent[1].body, false);
		assert.deepEqual([sent[1].body.state, sent[1].body.cityName], ['TX', 'Austin']);
	});

	test('a home gives its zip; a tour has its own number', async () => {
		await listen();
		upstream();
		await post(form({ type: 'tour', propertyId: 'p-1', name: 'Zelda' }));
		assert.equal(sent[0].body.zipcode, '78702');
		assert.equal(sent[0].body.hotLeadType, 306);
		assert.equal('lastName' in sent[0].body, false);
	});

	test('no zip: invalid_input, nothing sent; a property outage is unavailable', async () => {
		await listen();
		upstream({ listing: 404 });
		for (const more of [{ geoPath: 'tx' }, { geoPath: undefined, propertyId: 'p-1' }]) {
			const { response, body } = await post(form(more));
			assert.equal(response.status, 400);
			assert.equal(Object.values(body.error.fields)[0], 'no_zipcode');
		}
		upstream({ listing: 500 });
		assert.equal((await post(form({ propertyId: 'p-1' }))).response.status, 503);
		assert.deepEqual(sent, []);
	});

	test('one key sends once per session; a failed send may be retried', async () => {
		await listen();
		upstream({ lead: 500 });
		const body = form();
		const failed = await post(body);
		assert.equal(failed.response.status, 503);
		clean(failed.text);
		answers.lead = {};
		assert.equal((await post(body)).response.status, 200);
		assert.equal((await post(body)).response.status, 200);
		assert.equal(sent.length, 2);
		assert.equal((await post(body, { session: 'two' })).response.status, 200);
		assert.equal(sent.length, 3);
	});

	test('bad input and a bad origin never reach the upstream', async () => {
		await listen();
		upstream();
		for (const more of [{ type: 'valuation' }, { email: 'no' }, { phone: '12' }]) {
			assert.equal((await post(form(more))).response.status, 400);
		}
		assert.equal((await post(form({ userId: '7' }))).response.status, 400);
		const evil = await post(form(), { origin: 'https://evil.example' });
		assert.equal(evil.response.status, 403);
		assert.deepEqual(sent, []);
	});

	test('more than 5 a minute from one address: too_many', async () => {
		await listen();
		upstream();
		for (let i = 0; i < 5; i++) await post(form());
		assert.equal((await post(form())).response.status, 429);
	});

	test('placeholder consent text: production does not send, stage does', async () => {
		const { mode } = config;
		try {
			for (const [name, status] of [
				['production', 503],
				['stage', 200],
			]) {
				config.mode = name;
				logs.length = 0;
				await listen();
				upstream();
				assert.equal((await post(form())).response.status, status, name);
				assert.equal(sent.length, status === 200 ? 1 : 0);
				const warned = logs.filter((line) => line.startsWith('[lead] off'));
				assert.equal(warned.length, status === 200 ? 0 : 1);
			}
		} finally {
			config.mode = mode;
		}
	});

	test('zip by path', () => {
		assert.equal(searchZipcodeByPath('tx/78799', GEO), '78799');
		assert.equal(searchZipcodeByPath('tx/austin/x_neighborhood', GEO), '78701');
		assert.equal(searchZipcodeByPath('tx/nowhere', GEO), null);
	});
});
