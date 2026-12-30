/** Property search needs a sign-in: APIs, page state and server HTML. Upstream is stubbed. */
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import { createServer } from 'vite';
import apiRouter from '../server/routes/api.ts';
import soaPropertyRouter from '../server/routes/api.soa.property.ts';
import { loadPropertySearchPageState } from '../server/utils/propertyPageState.ts';
import soaConfig from '../server/soa/config.js';

const realFetch = globalThis.fetch;
const domain = soaConfig.propertyApiDomain;
const session = { user: { id: 'u1', firstName: 'Ann' } };
let upstream = 0;
let server;
let base;

before(async () => {
	soaConfig.propertyApiDomain = 'http://soa.test';
	globalThis.fetch = async (url, init) => {
		if (!String(url).startsWith('http://soa.test')) return realFetch(url, init);
		upstream++;
		return Response.json({ listings: [{ id: 'l1' }], totalCount: 7 });
	};
	const app = express();
	app.use((req, _res, next) => {
		req.session = req.get('x-signed-in') ? session : {};
		next();
	});
	app.use('/api', apiRouter);
	app.use('/api/soa/property', soaPropertyRouter);
	server = app.listen(0);
	await new Promise((resolve) => server.once('listening', resolve));
	base = `http://127.0.0.1:${server.address().port}`;
});

after(() => {
	server.close();
	globalThis.fetch = realFetch;
	soaConfig.propertyApiDomain = domain;
});

const ROUTES = [
	['GET', '/api/property/search?ne=30.4,-97.6&sw=30.2,-97.9&zoom=12'],
	['GET', '/api/property/search/tx/austin'],
	['GET', '/api/property/tx/austin'],
	['POST', '/api/soa/property/searchHouse'],
];

test('signed out: 401, private, no upstream call', async () => {
	for (const [method, path] of ROUTES) {
		upstream = 0;
		const response = await fetch(base + path, { method });
		assert.equal(response.status, 401, path);
		assert.equal(response.headers.get('cache-control'), 'private, no-store', path);
		assert.equal((await response.json()).error.code, 'login_required', path);
		assert.equal(upstream, 0, path);
	}
});

test('signed in: the search runs', async () => {
	for (const [method, path] of ROUTES) {
		upstream = 0;
		const response = await fetch(base + path, { method, headers: { 'x-signed-in': '1' } });
		assert.equal(response.status, 200, path);
		assert.ok(upstream > 0, path);
	}
});

test('page state: no search and no results when signed out, also with ?signedIn', async () => {
	const load = (extra) =>
		loadPropertySearchPageState({
			path: '/property/tx/austin',
			query: { geoPath: 'tx/austin', signedIn: 'true' },
			...extra,
		});
	upstream = 0;
	const out = await load({ session: {} });
	assert.equal(upstream, 0);
	assert.deepEqual(out.state.articles, []);
	assert.equal(out.state.articleTotalCount, 0);
	assert.deepEqual(out.state.uiData.data.articles, []);
	const signedIn = await load({ session });
	assert.ok(upstream > 0);
	assert.equal(signedIn.state.articleTotalCount, 7);
});

test('SSR: a signed-out search page asks to sign in', async () => {
	const vite = await createServer({ server: { middlewareMode: true }, appType: 'custom' });
	try {
		const { render } = await vite.ssrLoadModule('/client/src/entry-server.ts');
		const out = await render('/property/tx/austin');
		assert.match(out.html, /Sign in to see results/);
		assert.doesNotMatch(out.html, /No homes match/);
		const signedIn = await render('/property/tx/austin', { user: { firstName: 'Ann' } });
		assert.match(signedIn.html, /No homes match/);
	} finally {
		await vite.close();
	}
});
