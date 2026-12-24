/** PLT-03: the GA4 listener with a fake page. No network, no script is ever fetched. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { GA_EVENTS, installGa } from '../client/src/utils/ga.ts';
import { emit } from '../client/src/utils/event.ts';
import { TRACK_EVENTS } from '../helpers/trackEvents.ts';

const scripts = [];
const set = (name, value) =>
	Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });
set('window', { requestIdleCallback: (cb) => cb(), addEventListener() {} });
set('navigator', {});
set('location', { origin: 'https://app.example.com' });
set('document', {
	readyState: 'complete',
	referrer: 'https://other.example.com/find?q=1+Main+St',
	title: '1 Main St',
	head: { appendChild: (el) => scripts.push(el) },
	createElement: () => ({}),
});

let hook;
const router = {
	afterEach: (cb) => (hook = cb),
	isReady: () => Promise.resolve(),
	currentRoute: { value: { path: '/property' } },
};

test('empty id: no script, no listener, no data layer', () => {
	installGa('', router);
	assert.equal(scripts.length, 0);
	assert.equal(hook, undefined);
	assert.equal(window.dataLayer, undefined);
});

test('Do Not Track or Global Privacy Control: nothing loads', () => {
	for (const signal of [{ doNotTrack: '1' }, { globalPrivacyControl: true }]) {
		set('navigator', signal);
		installGa('G-TEST', router);
	}
	set('navigator', {});
	assert.equal(scripts.length, 0);
});

test('one script, one page view per path, mapped events, no private data', async () => {
	installGa('G-TEST', router);
	installGa('G-TEST', router);
	await Promise.resolve();
	hook({ path: '/property' });
	hook({ path: '/property/tx?q=1+Main+St#a' });
	hook({ path: '/nowhere' }, null, new Error('aborted'));
	emit('track', {
		component: 'workflow',
		event: 'workflow_step',
		data: { id: 'valuation', step: 'home', email: 'a@b.co', address: '1 Main St' },
	});
	emit('track', { event: 'not_listed', data: { id: 'x' } });

	assert.equal(scripts.length, 1);
	assert.match(scripts[0].src, /gtag\/js\?id=G-TEST$/);
	const calls = window.dataLayer.map((args) => [...args]);
	assert.deepEqual(
		calls.filter((c) => c[1] === 'page_view').map((c) => c[2].page_location),
		['https://app.example.com/property', 'https://app.example.com/property/tx'],
	);
	const events = calls.filter((c) => c[0] === 'event' && c[1] !== 'page_view');
	assert.deepEqual(events, [['event', 'workflow_step', { id: 'valuation', step: 'home' }]]);
	assert.equal(calls.find((c) => c[0] === 'config')[2].send_page_view, false);
	assert.doesNotMatch(JSON.stringify(calls.slice(1)), /Main|a@b|\?/);
});

test('the GA table names only listed events', () => {
	assert.deepEqual(
		Object.keys(GA_EVENTS).filter((name) => !TRACK_EVENTS[name]),
		[],
	);
});
