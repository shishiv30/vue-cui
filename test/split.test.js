/** PLT-04: the Split adapter and the values added to page state. No SDK, no network. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { createPinia, setActivePinia } from 'pinia';
import config from '../server/config.ts';
import { createSplit, split } from '../server/utils/split.ts';
import { withPublicState } from '../server/utils/publicState.ts';
import { usePropertyStore } from '../client/src/store.ts';

const FLAGS = ['app_a', 'app_b'];
const OFF = { app_a: 'control', app_b: 'control' };
const res = () => {
	const headers = {};
	return { headers, set: (name, value) => (headers[name] = value) };
};

function fakeSdk(getTreatments, isReady = true) {
	return () =>
		Promise.resolve({
			SplitFactory: () => ({
				client: () => ({
					Event: { SDK_READY: 'ready' },
					on: (_event, cb) => isReady && cb(),
					getTreatments,
				}),
			}),
		});
}

const make = (options) => createSplit({ apiKey: () => 'key', flags: FLAGS, ...options });

test('no flags: no work and the page state is untouched', async () => {
	config.gaId = ''; // the developer's env files may set it
	const req = { session: {} };
	assert.equal(await split.searchTreatmentsByRequest(req), null);
	assert.deepEqual(req.session, {});
	const state = { title: 'x' };
	assert.equal(await withPublicState(req, res(), state), state);
	assert.equal(await withPublicState(req, res(), undefined), undefined);
});

test('no key: local file, else default; the SDK is never loaded', async () => {
	const file = path.join(mkdtempSync(path.join(tmpdir(), 'split-')), 'local.json');
	writeFileSync(file, JSON.stringify({ app_a: 'on' }));
	const load = () => assert.fail('loaded');
	const local = make({ apiKey: () => '', localFile: file, load });
	local.warm();
	assert.deepEqual(await local.searchTreatmentsByRequest({}), { app_a: 'on', app_b: 'control' });
	const none = make({ apiKey: () => '', localFile: `${file}.missing`, load });
	assert.deepEqual(await none.searchTreatmentsByRequest({}), OFF);
});

test('package missing, slow or failing: default, one warning', async (t) => {
	const warnings = t.mock.method(console, 'warn', () => {});
	const boom = () => {
		throw new Error('secret key in message');
	};
	const cases = [
		// The real import: the package is not installed.
		make({}),
		make({ load: fakeSdk(() => ({}), false), timeoutMs: 5 }),
		make({ load: fakeSdk(boom) }),
	];
	for (const source of cases) {
		for (let i = 0; i < 2; i++) {
			assert.deepEqual(await source.searchTreatmentsByRequest({ session: {} }), OFF);
		}
	}
	assert.equal(warnings.mock.callCount(), cases.length);
	assert.doesNotMatch(JSON.stringify(warnings.mock.calls), /secret/);
});

test('treatments: once per request, own anonymous key, none for bots', async () => {
	const keys = [];
	const source = make({
		load: fakeSdk((key) => {
			keys.push(key);
			return { app_a: 'on' };
		}),
	});
	const req = { sessionID: 'secret-session', session: {} };
	const first = await source.searchTreatmentsByRequest(req);
	assert.deepEqual(first, { app_a: 'on', app_b: 'control' });
	assert.equal(await source.searchTreatmentsByRequest(req), first);
	await source.searchTreatmentsByRequest({ session: req.session });
	assert.equal(keys.length, 2);
	assert.equal(keys[0], keys[1]);
	assert.notEqual(keys[0], 'secret-session');
	assert.deepEqual(await source.searchTreatmentsByRequest({}), OFF);
});

test('page state: server and store hold the same flags and GA id, not shared-cached', async () => {
	const source = make({ load: fakeSdk(() => ({ app_a: 'on' })) });
	const response = res();
	const gaId = config.gaId;
	config.gaId = 'G-TEST';
	const state = await withPublicState({ session: {} }, response, { title: 'x' }, source);
	config.gaId = gaId;

	setActivePinia(createPinia());
	const server = usePropertyStore();
	server.hydrate(state);
	const sent = JSON.parse(JSON.stringify(server.$state));
	setActivePinia(createPinia());
	const browser = usePropertyStore();
	browser.hydrate(sent);

	assert.deepEqual(browser.flags, { app_a: 'on', app_b: 'control' });
	assert.equal(browser.gaId, 'G-TEST');
	assert.match(response.headers['Cache-Control'], /private/);
});
