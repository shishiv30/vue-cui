/** The 60 s wait before another code is sent. */
/* global globalThis */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
	SEND_LOCK_SECONDS,
	clearSendLock,
	getSendLockSeconds,
	startSendLock,
} from '../client/src/utils/sendLock.ts';

const KEY = '5125550100';
const STORE_KEY = `codeSent:${KEY}`;

function useStorage(t) {
	const items = new Map();
	const original = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
	Object.defineProperty(globalThis, 'localStorage', {
		configurable: true,
		value: {
			get length() {
				return items.size;
			},
			key: (index) => [...items.keys()][index] ?? null,
			getItem: (key) => items.get(key) ?? null,
			setItem: (key, value) => items.set(key, String(value)),
			removeItem: (key) => items.delete(key),
		},
	});
	t.after(() => {
		if (original) Object.defineProperty(globalThis, 'localStorage', original);
		else delete globalThis.localStorage;
	});
	return items;
}

test('a send locks the key for 60 seconds, rounded up, then the entry goes', (t) => {
	const items = useStorage(t);
	t.mock.timers.enable({ apis: ['Date'], now: 1_000_000 });
	assert.equal(getSendLockSeconds(KEY), 0);
	startSendLock(KEY);
	assert.equal(items.get(STORE_KEY), '1000000');
	assert.equal(getSendLockSeconds(KEY), SEND_LOCK_SECONDS);
	assert.equal(getSendLockSeconds('other'), 0);
	t.mock.timers.tick(18_500);
	assert.equal(getSendLockSeconds(KEY), 42);
	t.mock.timers.tick(41_499);
	assert.equal(getSendLockSeconds(KEY), 1);
	t.mock.timers.tick(1);
	assert.equal(getSendLockSeconds(KEY), 0);
	assert.equal(items.has(STORE_KEY), false);
});

test('clear, a bad value and a future time unlock and remove the entry', (t) => {
	const items = useStorage(t);
	startSendLock(KEY);
	clearSendLock(KEY);
	assert.equal(items.has(STORE_KEY), false);
	for (const bad of ['abc', '', String(Date.now() + 5000)]) {
		items.set(STORE_KEY, bad);
		assert.equal(getSendLockSeconds(KEY), 0, bad);
		assert.equal(items.has(STORE_KEY), false, bad);
	}
});

test('a new send sweeps finished entries of other keys only', (t) => {
	const items = useStorage(t);
	t.mock.timers.enable({ apis: ['Date'], now: 1_000_000 });
	items.set('codeSent:old', String(Date.now() - SEND_LOCK_SECONDS * 1000));
	items.set('codeSent:bad', 'abc');
	items.set('codeSent:running', String(Date.now() - 1000));
	items.set('theme', 'dark');
	startSendLock(KEY);
	assert.deepEqual([...items.keys()], ['codeSent:running', 'theme', STORE_KEY]);
});

test('no storage (SSR) or blocked storage means no lock and no error', (t) => {
	useStorage(t);
	const blocked = () => {
		throw new Error('blocked');
	};
	for (const value of [undefined, { getItem: blocked, setItem: blocked, removeItem: blocked }]) {
		Object.defineProperty(globalThis, 'localStorage', { configurable: true, value });
		startSendLock(KEY);
		clearSendLock(KEY);
		assert.equal(getSendLockSeconds(KEY), 0);
	}
});
