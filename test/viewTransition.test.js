import assert from 'node:assert/strict';
import test from 'node:test';
import { ref } from 'vue';
import { layoutFromFlags, useViewTransition } from '../client/src/pages/useViewTransition.ts';

function classList(initial = []) {
	const set = new Set(initial);
	return {
		add: (...names) => names.forEach((name) => set.add(name)),
		remove: (...names) => names.forEach((name) => set.delete(name)),
		contains: (name) => set.has(name),
		toggle: (name, force) => {
			if (force === true) set.add(name);
			else if (force === false) set.delete(name);
			else if (set.has(name)) set.delete(name);
			else set.add(name);
		},
	};
}

function mockMatchMedia({ case2 = true, reduce = false } = {}) {
	global.matchMedia = (query) => ({
		matches: query.includes('prefers-reduced-motion') ? reduce : case2,
		media: query,
		addEventListener() {},
		removeEventListener() {},
	});
}

test('closing a listing: the cards are measured before and after it leaves, then move', async () => {
	global.requestAnimationFrame = (cb) => {
		cb();
		return 0;
	};
	const realTimeout = global.setTimeout;
	global.setTimeout = (fn) => {
		fn();
		return 0;
	};
	mockMatchMedia({ case2: false });
	let open = true;
	let flipped = '';
	const item = {
		style: {
			set transform(value) {
				if (value) flipped = value;
			},
			get transform() {
				return flipped;
			},
		},
		getBoundingClientRect: () => ({ top: 0, left: open ? 0 : 100, width: 10, height: 10 }),
		addEventListener() {},
		removeEventListener() {},
	};
	const { animating, runLayoutChange } = useViewTransition(ref({ querySelectorAll: () => [item] }));
	await runLayoutChange(
		layoutFromFlags({ chat: false, map: false, detail: false }),
		() => (open = false),
		layoutFromFlags({ chat: false, map: false, detail: true }),
	);
	assert.equal(flipped, 'translate(-100px, 0px)');
	assert.equal(animating.value, false);
	delete global.requestAnimationFrame;
	global.setTimeout = realTimeout;
});

test('a switch without a card move still applies the page changes', async () => {
	let applied = 0;
	const { runLayoutChange } = useViewTransition(ref(null));
	await runLayoutChange(
		layoutFromFlags({ chat: false, map: true, detail: false }),
		() => applied++,
		layoutFromFlags({ chat: false, map: true, detail: false }),
	);
	await runLayoutChange(
		layoutFromFlags({ chat: false, map: true, detail: false }),
		() => applied++,
		layoutFromFlags({ chat: false, map: true, detail: false }),
	);
	assert.equal(applied, 2);
});

test('layoutFromFlags: full, half, none', () => {
	assert.deepEqual(layoutFromFlags({ chat: false, map: false, detail: false }), {
		result: 'full',
		left: null,
		right: null,
	});
	assert.deepEqual(layoutFromFlags({ chat: false, map: false, detail: true }), {
		result: 'half',
		left: null,
		right: 'detail',
	});
	assert.deepEqual(layoutFromFlags({ chat: true, map: false, detail: true }), {
		result: 'none',
		left: 'chat',
		right: 'detail',
	});
});

test('case 2 pair A open: items stay, then detail arrives', async () => {
	mockMatchMedia({ case2: true });
	const phases = [];
	const realTimeout = global.setTimeout;
	global.setTimeout = (fn) => {
		fn();
		return 0;
	};
	const detail = {
		classList: classList(),
		focus() {},
		hasAttribute: () => true,
		setAttribute() {},
	};
	const page = {
		classList: classList(['result-list', 'view-grid']),
		style: { setProperty() {}, removeProperty() {} },
		querySelectorAll: (sel) => (String(sel).includes('panel-arrive') ? [detail] : []),
		querySelector: (sel) => (sel === '.detail' ? detail : null),
	};
	const { runLayoutChange } = useViewTransition(ref(page));
	await runLayoutChange(
		layoutFromFlags({ chat: false, map: false, detail: true }),
		() => {
			phases.push(page.classList.contains('await-detail') ? 'layout-await' : 'layout');
			page.classList.remove('result-list', 'view-grid');
			page.classList.add('result-detail', 'view-grid');
		},
		layoutFromFlags({ chat: false, map: false, detail: false }),
	);
	assert.deepEqual(phases, ['layout-await']);
	assert.equal(page.classList.contains('await-detail'), false);
	assert.equal(detail.classList.contains('panel-arrive'), false);
	global.setTimeout = realTimeout;
});

test('case 2 pair B to none: items leave before layout', async () => {
	mockMatchMedia({ case2: true });
	const phases = [];
	const realTimeout = global.setTimeout;
	global.setTimeout = (fn) => {
		fn();
		return 0;
	};
	const detail = {
		classList: classList(),
		focus() {},
		hasAttribute: () => true,
		setAttribute() {},
	};
	const map = { classList: classList() };
	const page = {
		classList: classList(['result-list', 'view-map']),
		style: { setProperty() {}, removeProperty() {} },
		querySelectorAll: (sel) => (sel.includes('panel-leave') ? [] : []),
		querySelector: (sel) => {
			if (sel === '.detail') return detail;
			if (sel === '.result-map') return map;
			return null;
		},
	};
	const { runLayoutChange } = useViewTransition(ref(page));
	await runLayoutChange(
		layoutFromFlags({ chat: false, map: true, detail: true }),
		() => {
			phases.push(page.classList.contains('items-leave') ? 'leave-then-layout' : 'layout-first');
			page.classList.remove('result-list');
			page.classList.add('result-detail');
		},
		layoutFromFlags({ chat: false, map: true, detail: false }),
	);
	assert.deepEqual(phases, ['leave-then-layout']);
	global.setTimeout = realTimeout;
});

test('reduced motion skips case 2 animation', async () => {
	mockMatchMedia({ case2: true, reduce: true });
	let applied = 0;
	const page = {
		classList: classList(['result-list', 'view-grid']),
		style: { setProperty() {}, removeProperty() {} },
		querySelectorAll: () => [],
		querySelector: () => null,
	};
	const { animating, runLayoutChange } = useViewTransition(ref(page));
	await runLayoutChange(
		layoutFromFlags({ chat: false, map: true, detail: false }),
		() => {
			applied += 1;
		},
		layoutFromFlags({ chat: false, map: false, detail: false }),
	);
	assert.equal(applied, 1);
	assert.equal(animating.value, false);
	assert.equal(page.classList.contains('await-map'), false);
});

test('case 2 pair A close: detail leaves before items relayout', async () => {
	mockMatchMedia({ case2: true });
	const phases = [];
	const realTimeout = global.setTimeout;
	global.setTimeout = (fn) => {
		fn();
		return 0;
	};
	const detail = {
		classList: classList(),
		focus() {},
		hasAttribute: () => true,
		setAttribute() {},
	};
	const page = {
		classList: classList(['result-detail', 'view-grid']),
		style: { setProperty() {}, removeProperty() {} },
		querySelectorAll: (sel) => (String(sel).includes('panel-leave') ? [detail] : []),
		querySelector: (sel) => (sel === '.detail' ? detail : null),
	};
	const { runLayoutChange } = useViewTransition(ref(page));
	await runLayoutChange(
		layoutFromFlags({ chat: false, map: false, detail: false }),
		() => {
			phases.push(detail.classList.contains('panel-leave') ? 'leave-then-layout' : 'layout-first');
			page.classList.remove('result-detail');
			page.classList.add('result-list');
		},
		layoutFromFlags({ chat: false, map: false, detail: true }),
	);
	assert.deepEqual(phases, ['leave-then-layout']);
	global.setTimeout = realTimeout;
});

test('case 2 pair B close: detail leaves, then items arrive', async () => {
	mockMatchMedia({ case2: true });
	const phases = [];
	const realTimeout = global.setTimeout;
	global.setTimeout = (fn) => {
		fn();
		return 0;
	};
	const detail = {
		classList: classList(),
		focus() {},
		hasAttribute: () => true,
		setAttribute() {},
	};
	const map = { classList: classList() };
	const page = {
		classList: classList(['result-detail', 'view-map']),
		style: { setProperty() {}, removeProperty() {} },
		querySelectorAll: (sel) => (String(sel).includes('panel-leave') ? [detail] : []),
		querySelector: (sel) => {
			if (sel === '.detail') return detail;
			if (sel === '.result-map') return map;
			return sel === 'section.result' ? null : null;
		},
	};
	const { runLayoutChange } = useViewTransition(ref(page));
	await runLayoutChange(
		layoutFromFlags({ chat: false, map: true, detail: false }),
		() => {
			phases.push(detail.classList.contains('panel-leave') ? 'leave-then-layout' : 'layout-first');
			phases.push(page.classList.contains('await-items') ? 'await-items' : 'items-now');
			page.classList.remove('result-detail');
			page.classList.add('result-list');
		},
		layoutFromFlags({ chat: false, map: true, detail: true }),
	);
	assert.deepEqual(phases, ['leave-then-layout', 'await-items']);
	global.setTimeout = realTimeout;
});
