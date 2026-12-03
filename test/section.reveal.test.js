/** Geo sections fly in one at a time: a page-wide queue behind `isLoadingSection`. */
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { effectScope, nextTick, ref } from 'vue';
import { revealQueueState, useSectionReveal } from '../client/src/components/sectionReveal.js';

describe('useSectionReveal', () => {
	test('one reveal at a time; next starts when the running one ends; empty skips', async () => {
		const scope = effectScope();
		const a = { loading: ref(true), model: ref(null) };
		const b = { loading: ref(true), model: ref(null) };
		const c = { loading: ref(true), model: ref(null) };
		const [ra, rb, rc] = scope.run(() =>
			[a, b, c].map((s) =>
				useSectionReveal(
					() => s.loading.value,
					() => !!s.model.value,
				),
			),
		);
		assert.equal(ra.shown.value, false);
		c.loading.value = false; // empty: no turn
		a.model.value = 1;
		a.loading.value = false;
		b.model.value = 1;
		b.loading.value = false;
		await nextTick();
		assert.equal(ra.shown.value, true);
		assert.equal(ra.revealing.value, true);
		assert.equal(rb.shown.value, false, 'b waits while a flies in');
		assert.deepEqual(revealQueueState(), { isLoadingSection: true, waiting: 1 });
		ra.onRevealed();
		assert.equal(rb.shown.value, true);
		assert.equal(rc.shown.value, false);
		rb.onRevealed();
		assert.deepEqual(revealQueueState(), { isLoadingSection: false, waiting: 0 });
		scope.stop();
	});

	test('ready at setup (SSR data) → shown, no queue', () => {
		const scope = effectScope();
		const r = scope.run(() =>
			useSectionReveal(
				() => false,
				() => true,
			),
		);
		assert.equal(r.shown.value, true);
		assert.equal(r.revealing.value, false);
		scope.stop();
	});
});
