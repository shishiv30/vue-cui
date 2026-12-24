/** PLT-02: the event list, the browser collector and `/api/track`. A local server, no network. */
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import express from 'express';
import config from '../server/config.ts';
import router from '../server/routes/api.track.ts';
import { cleanEvent, TRACK_EVENTS } from '../helpers/trackEvents.ts';
import { emit } from '../client/src/utils/event.ts';
import { installTracking } from '../client/src/utils/track.ts';

const PRIVATE = {
	email: 'ann@example.com',
	phone: '5125551234',
	name: 'Ann Lee',
	address: '12 Main Street',
	answers: { a: 'x' },
	amount: 450000,
	search: '3 bed homes',
};
const step = (data = {}) => ({
	component: 'workflow',
	event: 'workflow_step',
	data: { id: 'valuation', version: 1, step: 'house', ...data },
});
let server;

before(async () => {
	const app = express();
	app.use('/api/track', router);
	server = app.listen(0);
	await new Promise((resolve) => server.once('listening', resolve));
});
after(() => server.close());

function post(body, headers = {}) {
	const all = { Origin: config.postOrigins[0], 'Content-Type': 'application/json', ...headers };
	return new Promise((resolve, reject) => {
		const options = {
			port: server.address().port,
			path: '/api/track',
			method: 'POST',
			headers: all,
		};
		http
			.request(options, (res) => {
				res.resume();
				res.on('end', () => resolve(res.statusCode));
			})
			.on('error', reject)
			.end(typeof body === 'string' ? body : JSON.stringify(body));
	});
}

test('no event may carry a private key; unknown events and keys are dropped', () => {
	for (const { keys } of Object.values(TRACK_EVENTS)) {
		assert.deepEqual(
			keys.filter((key) => key in PRIVATE),
			[],
		);
	}
	assert.deepEqual(cleanEvent(step(PRIVATE)), step());
	assert.equal(cleanEvent({ event: 'not_listed', data: PRIVATE }), null);
	assert.equal(cleanEvent({ event: 'toString' }), null);
	assert.equal(cleanEvent(null), null);
	// A private value under an allowed key is dropped too.
	const { amount, ...text } = PRIVATE;
	for (const value of [...Object.values(text), 5125551234, amount * 100]) {
		assert.deepEqual(cleanEvent(step({ step: value })).data, { id: 'valuation', version: 1 });
	}
});

test('log lines hold the event and nothing about the sender', async (t) => {
	const lines = [];
	t.mock.method(console, 'log', (line) => lines.push(line));
	const events = [step(PRIVATE), { event: 'nope', data: PRIVATE }];
	const status = await post(
		{ events, email: PRIVATE.email },
		{ Cookie: 'connect.sid=abc123', 'User-Agent': 'agent-x' },
	);
	assert.equal(status, 200);
	assert.deepEqual(lines.map(JSON.parse), [{ step: 'track', ...step() }]);
});

test('origin, shape, size and rate are checked', async (t) => {
	t.mock.method(console, 'log', () => {});
	assert.equal(await post({ events: [] }, { Origin: 'https://evil.example' }), 403);
	assert.equal(await post({ events: 'x' }), 400);
	assert.equal(await post({ events: Array(51).fill(step()) }), 400);
	assert.equal(await post({ events: [step({ step: 'x'.repeat(20_000) })] }), 400);
	const statuses = [];
	for (let i = 0; i < 61; i++) statuses.push(await post({ events: [] }));
	assert.equal(statuses.at(-1), 429);
});

test('the browser batches bus events and sends them as JSON', async (t) => {
	const sent = [];
	const listeners = {};
	const listen = (name, cb) => (listeners[name] = cb);
	Object.assign(global, {
		window: { addEventListener: listen },
		document: { addEventListener: listen, visibilityState: 'hidden' },
	});
	const beacon = t.mock.fn((url, blob) => sent.push({ url, blob }) > 0);
	const { navigator } = global;
	Object.defineProperty(global, 'navigator', {
		configurable: true,
		value: { sendBeacon: beacon },
	});
	const realFetch = global.fetch;
	t.after(() => {
		delete global.window;
		delete global.document;
		global.fetch = realFetch;
		Object.defineProperty(global, 'navigator', { configurable: true, value: navigator });
	});

	const flush = installTracking();
	emit('track', step(PRIVATE));
	emit('track', { event: 'nope' });
	assert.equal(sent.length, 0);
	listeners.visibilitychange();
	assert.equal(sent[0].url, '/api/track');
	assert.equal(sent[0].blob.type, 'application/json');
	assert.deepEqual(JSON.parse(await sent[0].blob.text()), { events: [step()] });

	// A full batch leaves at once.
	for (let i = 0; i < 20; i++) emit('track', step());
	assert.equal(sent.length, 2);

	// The beacon refuses: fetch, with the same type.
	const fetched = [];
	global.fetch = async (url, init) => fetched.push(init);
	beacon.mock.mockImplementation(() => {
		throw new TypeError('refused');
	});
	emit('track', step());
	flush();
	assert.equal(fetched[0].headers['Content-Type'], 'application/json');
	assert.equal(fetched[0].keepalive, true);
});
