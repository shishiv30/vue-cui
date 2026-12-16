import { test } from 'node:test';
import assert from 'node:assert/strict';

test('showToast adds, replaces same text, and removes after ms', async () => {
	globalThis.window ??= globalThis;
	const { showToast, toasts } = await import('../client/src/components/toastModel.ts');
	showToast('a', 30);
	showToast('b', 30);
	showToast('a', 30);
	assert.deepEqual(
		toasts.value.map((t) => t.text),
		['b', 'a'],
	);
	await new Promise((r) => setTimeout(r, 60));
	assert.equal(toasts.value.length, 0);
});
