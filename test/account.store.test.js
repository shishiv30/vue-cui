/** Account store: favorites with undo, the action after sign-in, one lead per form. No network. */
import { beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { createPinia, setActivePinia } from 'pinia';
import { computed } from 'vue';
import { useAccountStore, usePropertyStore } from '../client/src/store.ts';
import { on } from '../client/src/utils/event.ts';
import { cleanEvent } from '../helpers/trackEvents.ts';

let calls = [];
let tracked = [];
let answers = {};
on('track.test', (payload) => tracked.push(cleanEvent(payload)));

const reply = (status, body) => ({
	ok: status < 300,
	status,
	json: () => Promise.resolve(body),
});
const down = () => reply(503, { error: { code: 'unavailable' } });

globalThis.fetch = (url, init) => {
	calls.push({ url, body: init?.body && JSON.parse(init.body) });
	const answer = answers[url];
	if (answer) return Promise.resolve(answer());
	return Promise.resolve(reply(200, url === '/api/favorite/list' ? { items: [] } : { ok: true }));
};

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));
const urls = () => calls.map((call) => call.url);
let account;
let store;

beforeEach(() => {
	calls = [];
	tracked = [];
	answers = {};
	setActivePinia(createPinia());
	account = useAccountStore();
	store = usePropertyStore();
});

test('signed out: the heart opens the dialog and finishes after sign-in', async () => {
	await account.setFavorite('p1', true);
	assert.equal(account.signInOpen, true);
	assert.deepEqual(calls, []);
	account.signedIn({ firstName: 'Ann' });
	await settle();
	assert.equal(account.signInOpen, false);
	assert.deepEqual(store.user, { firstName: 'Ann' });
	assert.deepEqual(account.favoriteIds, ['p1']);
	assert.deepEqual(urls().sort(), ['/api/favorite/add', '/api/favorite/list']);
	assert.deepEqual(tracked, [{ component: 'account', event: 'favorite_add', data: {} }]);
});

test('activation: signed in while the dialog stays open, the action waits', async () => {
	await account.setFavorite('p1', true);
	account.startSession({ firstName: 'Ann' });
	await settle();
	assert.equal(account.signInOpen, true);
	assert.deepEqual(store.user, { firstName: 'Ann' });
	assert.ok(!urls().includes('/api/favorite/add'));
	account.finishSignIn();
	await settle();
	assert.equal(account.signInOpen, false);
	assert.ok(urls().includes('/api/favorite/add'));
});

test('closing the dialog drops the waiting action', async () => {
	await account.setFavorite('p1', true);
	account.closeSignIn();
	account.signedIn({ firstName: 'Ann' });
	await settle();
	assert.ok(!urls().includes('/api/favorite/add'));
});

test('a failed favorite call is undone; the list is read once', async () => {
	store.user = { firstName: 'Ann' };
	answers['/api/favorite/list'] = () =>
		reply(200, { items: [{ propertyId: 'p2', listing: null }] });
	answers['/api/favorite/remove'] = down;
	await account.loadFavorites();
	const removing = account.setFavorite('p2', false);
	assert.deepEqual(account.favoriteIds, [], 'at once');
	await removing;
	assert.deepEqual(account.favoriteIds, ['p2']);
	await account.loadFavorites();
	await account.loadFavorites(true);
	assert.equal(urls().filter((url) => url === '/api/favorite/list').length, 1);
	assert.deepEqual(tracked, []);
});

test('an ended session asks to sign in again', async () => {
	store.user = { firstName: 'Ann' };
	answers['/api/favorite/add'] = () => reply(401, { error: { code: 'login_required' } });
	await account.setFavorite('p1', true);
	assert.equal(store.user, null);
	assert.equal(account.signInOpen, true);
	assert.deepEqual(account.favoriteIds, []);
});

test('a background read with an ended session signs out without the dialog', async () => {
	store.user = { firstName: 'Ann' };
	answers['/api/favorite/list'] = () => reply(401, { error: { code: 'login_required' } });
	await account.loadFavorites();
	assert.equal(store.user, null);
	assert.equal(account.signInOpen, false);
	assert.equal(account.favoritesState, 'idle');
});

test('a background read does not close the dialog an action opened', async () => {
	store.user = { firstName: 'Ann' };
	const ended = () => reply(401, { error: { code: 'login_required' } });
	answers['/api/favorite/list'] = ended;
	answers['/api/search/save'] = ended;
	const saving = account.saveSearch('Austin', '/property/tx/austin');
	await Promise.all([saving, account.loadFavorites()]);
	assert.equal(account.signInOpen, true);
	assert.equal(typeof account.pending, 'function');
});

test('a lead keeps its key for a retry and is sent once, also over a sign-in', async () => {
	const body = { type: 'contact', name: 'Ann B', email: 'a@b.co', phone: '5125551234' };
	answers['/api/lead/send'] = down;
	assert.equal((await account.sendLead('p1', body)).ok, false);
	delete answers['/api/lead/send'];
	const [first, second] = await Promise.all([
		account.sendLead('p1', body),
		account.sendLead('p1', body),
	]);
	assert.equal(first.ok, true);
	assert.equal(second, null);
	account.signedIn({ firstName: 'Ann' });
	assert.equal(await account.sendLead('p1', body), null);
	const sent = calls.filter((call) => call.url === '/api/lead/send');
	assert.equal(sent.length, 2);
	assert.equal(sent[0].body.key, sent[1].body.key);
	assert.match(sent[0].body.key, /^[\w-]{8,64}$/);
	assert.deepEqual(tracked, [
		{ component: 'account', event: 'lead_send', data: { type: 'contact' } },
	]);
});

test('a saved search: once, removed, and put back when removing fails', async () => {
	store.user = { firstName: 'Ann' };
	await account.saveSearch('Austin', '/property/tx/austin');
	await account.saveSearch('Austin', '/property/tx/austin');
	assert.equal(urls().filter((url) => url === '/api/search/save').length, 1);
	const item = { searchId: 's1', name: 'Austin', url: '/property/tx/austin' };
	account.searches = [item];
	answers['/api/search/remove'] = down;
	await account.removeSearch('s1');
	assert.deepEqual(account.searches, [item]);
	delete answers['/api/search/remove'];
	await account.removeSearch('s1');
	assert.deepEqual(account.searches, []);
	assert.deepEqual(account.savedUrls, []);
});

test('saved searches fill savedUrls; a quiet read opens no dialog', async () => {
	store.user = { firstName: 'Ann' };
	const items = [{ searchId: 's1', name: 'Austin', url: '/property/tx/austin' }];
	answers['/api/search/list'] = () => reply(200, { items });
	await account.loadSearches(true);
	assert.deepEqual(account.savedUrls, ['/property/tx/austin']);
	answers['/api/search/list'] = () => reply(401, { error: { code: 'login_required' } });
	await account.loadSearches(true);
	assert.equal(account.signInOpen, false);
});

test('the UI sees busy and sent from the first send, after success and failure', async () => {
	const body = { type: 'contact', name: 'Ann B', email: 'a@b.co', phone: '5125551234' };
	for (const [id, ok] of [
		['good', true],
		['bad', false],
	]) {
		answers['/api/lead/send'] = ok ? undefined : down;
		// As LeadForm reads it: cached until a tracked write.
		const busy = computed(() => !!account.leads[id]?.busy);
		const sent = computed(() => !!account.leads[id]?.sent);
		assert.deepEqual([busy.value, sent.value], [false, false]);
		const sending = account.sendLead(id, body);
		assert.deepEqual([busy.value, sent.value], [true, false]);
		await sending;
		assert.deepEqual([busy.value, sent.value], [false, ok]);
	}
});

test('ids that came with the page are not asked for again', async () => {
	store.hydrate({ user: { firstName: 'Ann' }, favoriteIds: ['p9'] });
	assert.deepEqual(account.favoriteIds, ['p9']);
	await account.loadFavorites();
	assert.deepEqual(calls, []);
	await account.loadFavorites(true);
	assert.deepEqual(urls(), ['/api/favorite/list']);
});
