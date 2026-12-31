import assert from 'node:assert/strict';
import test from 'node:test';
import { ref } from 'vue';
import { useViewTransition } from '../client/src/pages/useViewTransition.ts';

test('closing a listing: the cards are measured before and after it leaves, then move', async () => {
	globalThis.requestAnimationFrame = () => 0;
	let open = true;
	const item = {
		style: {},
		getBoundingClientRect: () => ({ top: 0, left: open ? 0 : 100, width: 10, height: 10 }),
	};
	const view = ref('detail');
	const { animating, applyView } = useViewTransition(ref({ querySelectorAll: () => [item] }), view);
	await applyView('grid', () => (open = false));
	assert.equal(view.value, 'grid');
	assert.equal(animating.value, true);
	assert.equal(item.style.transform, 'translate(-100px, 0px)');
	delete globalThis.requestAnimationFrame;
});

test('a switch without a card move still applies the page changes', async () => {
	let applied = 0;
	const { applyView } = useViewTransition(ref(null), ref('detail'));
	await applyView('map', () => applied++);
	await applyView('map', () => applied++);
	assert.equal(applied, 2);
});
