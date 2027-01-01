import assert from 'node:assert/strict';
import test from 'node:test';
import { computed, ref } from 'vue';
import { usePropertyLayout } from '../client/src/pages/usePropertyLayout.ts';

function mockMatchMedia({ case2 = true, reduce = true } = {}) {
	global.matchMedia = (query) => ({
		matches: query.includes('prefers-reduced-motion') ? reduce : case2,
		media: query,
		addEventListener() {},
		removeEventListener() {},
	});
}

test('layout status follows chat, map, and detail flags', () => {
	const view = ref('grid');
	const hasDetail = ref(false);
	const layout = usePropertyLayout(ref(null), view, hasDetail);
	assert.equal(layout.pageStatus.value['view-grid'], true);
	assert.equal(layout.pageStatus.value['result-list'], true);

	view.value = 'map';
	assert.equal(layout.showMap.value, true);
	assert.equal(layout.pageStatus.value['view-map'], true);

	layout.chatOpen.value = true;
	assert.equal(layout.pageStatus.value['view-chat'], true);
	assert.equal(layout.pageStatus.value['view-map'], false);

	hasDetail.value = true;
	assert.equal(layout.inDetail.value, true);
	assert.equal(layout.pageStatus.value['result-detail'], true);
	assert.equal(layout.snap({ chat: false, map: true, detail: true }).result, 'none');
});

test('open chat then close chat panel restores the list flags', async () => {
	mockMatchMedia({ reduce: true });
	const view = ref('grid');
	const hasDetail = computed(() => false);
	const layout = usePropertyLayout(ref(null), view, hasDetail);

	await layout.switchLayout(layout.snap({ chat: true }), () => {
		layout.chatOpen.value = true;
	});
	assert.equal(layout.chatOpen.value, true);
	assert.equal(layout.pageStatus.value['view-chat'], true);

	await layout.switchLayout(layout.snap({ chat: false }), () => {
		layout.chatOpen.value = false;
	});
	assert.equal(layout.chatOpen.value, false);
	assert.equal(layout.pageStatus.value['view-grid'], true);
});

test('close detail map clears the beside-detail map flag', async () => {
	mockMatchMedia({ reduce: true });
	const view = ref('detail');
	const hasDetail = ref(true);
	const layout = usePropertyLayout(ref(null), view, hasDetail, { detailMap: true });
	assert.equal(layout.detailMap.value, true);
	assert.equal(layout.showMap.value, true);

	let after = 0;
	await layout.switchLayout(layout.snap({ map: false, chat: false }), () => {
		layout.detailMap.value = false;
		after += 1;
	});
	assert.equal(layout.detailMap.value, false);
	assert.equal(after, 1);
	assert.equal(layout.snap().result, 'half');
});
