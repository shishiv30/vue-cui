import { nextTick, ref, type Ref } from 'vue';

export type PropertyView = 'grid' | 'detail' | 'map';

export type LayoutSnap = {
	result: 'full' | 'half' | 'none';
	left: 'map' | 'chat' | null;
	right: 'detail' | null;
};

const VIEW_FLIP_MS = 500;
// Same as `$case-2` in `Property.scss`: the two-column grid.
export const CASE2_QUERY = '(min-width: 640px), (orientation: landscape)';
const REDUCE_QUERY = '(prefers-reduced-motion: reduce)';

type ItemRect = { item: HTMLElement; top: number; left: number };

function setMotion(el: HTMLElement, transition: string, transform: string) {
	el.style.transition = transition;
	el.style.transform = transform;
}

function mediaMatches(query: string) {
	return typeof matchMedia === 'function' && matchMedia(query).matches;
}

function waitMs(ms: number) {
	return new Promise<void>((resolve) => {
		setTimeout(resolve, ms);
	});
}

/** Calls `done` once every element ends its transform transition, or after the flip time. */
function onTransformEnd(els: HTMLElement[], done: () => void) {
	let remaining = els.length;
	let settled = false;
	const finish = () => {
		if (settled) {
			return;
		}
		settled = true;
		els.forEach((el) => el.removeEventListener('transitionend', onEnd));
		done();
	};
	const onEnd = (event: TransitionEvent) => {
		if (event.propertyName === 'transform' && --remaining <= 0) {
			finish();
		}
	};
	els.forEach((el) => el.addEventListener('transitionend', onEnd));
	setTimeout(finish, VIEW_FLIP_MS + 80);
}

function waitFlip(els: HTMLElement[]) {
	if (!els.length) {
		return Promise.resolve();
	}
	return new Promise<void>((resolve) => onTransformEnd(els, resolve));
}

export function layoutFromFlags(flags: {
	chat: boolean;
	map: boolean;
	detail: boolean;
}): LayoutSnap {
	const left = flags.chat ? 'chat' : flags.map ? 'map' : null;
	const right = flags.detail ? 'detail' : null;
	const result = left && right ? 'none' : left || right ? 'half' : 'full';
	return { result, left, right };
}

/**
 * Grid ⇄ detail switch on the property page: the result cards FLIP to their new place.
 * Case 2: leave, then layout, then arrive. Close is the reverse of open.
 * CSS state: `.view-animating` while cards or panels move.
 */
export function useViewTransition(pageEl: Ref<HTMLElement | null>) {
	const animating = ref(false);
	let flipToken = 0;

	const resultItems = () =>
		Array.from(pageEl.value?.querySelectorAll<HTMLElement>('section.result li.item') ?? []);

	function panelEl(side: 'map' | 'chat' | 'detail') {
		const root = pageEl.value;
		if (!root) {
			return null;
		}
		if (side === 'detail') {
			return root.querySelector<HTMLElement>('.detail');
		}
		if (side === 'chat') {
			return root.querySelector<HTMLElement>('.result-chat');
		}
		return root.querySelector<HTMLElement>('.result-map');
	}

	function measureItems(): ItemRect[] {
		return resultItems()
			.map((item) => {
				setMotion(item, '', '');
				const rect = item.getBoundingClientRect();
				return { item, top: rect.top, left: rect.left, visible: rect.width > 0 && rect.height > 0 };
			})
			.filter((entry) => entry.visible);
	}

	function endFlip(token: number, from: ItemRect[], keepAnimating = false) {
		if (token !== flipToken) {
			return;
		}
		flipToken += 1;
		from.forEach(({ item }) => setMotion(item, '', ''));
		if (!keepAnimating) {
			animating.value = false;
		}
	}

	function playFlip(from: ItemRect[], token: number, keepAnimating = false) {
		const moves = from.filter((prev) => {
			const next = prev.item.getBoundingClientRect();
			const dx = prev.left - next.left;
			const dy = prev.top - next.top;
			if (dx === 0 && dy === 0) {
				return false;
			}
			setMotion(prev.item, 'none', `translate(${dx}px, ${dy}px)`);
			return true;
		});
		if (!moves.length) {
			endFlip(token, from, keepAnimating);
			return Promise.resolve();
		}
		return new Promise<void>((resolve) => {
			requestAnimationFrame(() => {
				if (token !== flipToken) {
					resolve();
					return;
				}
				moves.forEach(({ item }) => setMotion(item, '', ''));
				onTransformEnd(
					moves.map(({ item }) => item),
					() => {
						endFlip(token, from, keepAnimating);
						resolve();
					},
				);
			});
		});
	}

	function clearMotionClasses() {
		const root = pageEl.value;
		if (!root) {
			return;
		}
		root.classList.remove(
			'items-leave',
			'items-arrive',
			'items-fly-left',
			'items-fly-right',
			'await-items',
			'await-detail',
			'await-map',
			'await-chat',
		);
		root.querySelectorAll('.panel-leave, .panel-arrive, .panel-pending').forEach((el) => {
			el.classList.remove('panel-leave', 'panel-arrive', 'panel-pending');
		});
		root.style.removeProperty('--items-fly-x');
	}

	function setFlySide(from: LayoutSnap, to: LayoutSnap) {
		const root = pageEl.value;
		if (!root) {
			return;
		}
		const itemsLeave = from.result !== 'none' && to.result === 'none';
		const side = itemsLeave ? from : to;
		const listOnLeft = side.right === 'detail' && !side.left;
		root.classList.toggle('items-fly-left', listOnLeft);
		root.classList.toggle('items-fly-right', !listOnLeft);
		root.style.setProperty('--items-fly-x', listOnLeft ? '-80px' : '80px');
	}

	async function runCase2(from: LayoutSnap, to: LayoutSnap, apply: () => void) {
		const leftLeaving = !!(from.left && from.left !== to.left);
		const rightLeaving = !!(from.right && from.right !== to.right);
		const leftArriving = !!(to.left && from.left !== to.left);
		const rightArriving = !!(to.right && from.right !== to.right);
		const itemsLeave = from.result !== 'none' && to.result === 'none';
		const itemsArrive = from.result === 'none' && to.result !== 'none';
		const itemsFlip = from.result !== 'none' && to.result !== 'none';

		animating.value = true;
		setFlySide(from, to);
		try {
			await runCase2Motion(from, to, apply, {
				leftLeaving,
				rightLeaving,
				leftArriving,
				rightArriving,
				itemsLeave,
				itemsArrive,
				itemsFlip,
			});
		} finally {
			clearMotionClasses();
			animating.value = false;
		}
	}

	async function runCase2Motion(
		from: LayoutSnap,
		to: LayoutSnap,
		apply: () => void,
		flags: {
			leftLeaving: boolean;
			rightLeaving: boolean;
			leftArriving: boolean;
			rightArriving: boolean;
			itemsLeave: boolean;
			itemsArrive: boolean;
			itemsFlip: boolean;
		},
	) {
		const root = pageEl.value;
		const {
			leftLeaving,
			rightLeaving,
			leftArriving,
			rightArriving,
			itemsLeave,
			itemsArrive,
			itemsFlip,
		} = flags;

		if (leftLeaving && from.left) {
			panelEl(from.left)?.classList.add('panel-leave');
		}
		if (rightLeaving) {
			panelEl('detail')?.classList.add('panel-leave');
		}
		if (itemsLeave) {
			root?.classList.add('items-leave');
		}
		if (leftLeaving || rightLeaving || itemsLeave) {
			await waitMs(VIEW_FLIP_MS);
		}

		const measured = itemsFlip ? measureItems() : [];
		if (leftArriving && to.left) {
			root?.classList.add(to.left === 'chat' ? 'await-chat' : 'await-map');
		}
		if (rightArriving) {
			root?.classList.add('await-detail');
		}
		if (itemsArrive) {
			root?.classList.add('await-items');
		}
		apply();
		await nextTick();

		if (itemsArrive) {
			root?.classList.remove('await-items');
			root?.classList.add('items-arrive');
		}

		if (itemsFlip && measured.length) {
			flipToken += 1;
			const token = flipToken;
			await playFlip(measured, token, true);
		}

		if (leftArriving && to.left) {
			root?.classList.remove(to.left === 'chat' ? 'await-chat' : 'await-map');
			panelEl(to.left)?.classList.add('panel-arrive');
		}
		if (rightArriving) {
			root?.classList.remove('await-detail');
			panelEl('detail')?.classList.add('panel-arrive');
		}
		if (leftArriving || rightArriving || itemsArrive) {
			await waitMs(VIEW_FLIP_MS);
			const focusTarget =
				(to.right && panelEl('detail')) ||
				(to.left && panelEl(to.left)) ||
				root?.querySelector('section.result');
			if (focusTarget && typeof HTMLElement !== 'undefined' && focusTarget instanceof HTMLElement) {
				if (!focusTarget.hasAttribute('tabindex')) {
					focusTarget.setAttribute('tabindex', '-1');
				}
				focusTarget.focus({ preventScroll: true });
			}
		}
	}

	/**
	 * Layout switch. `to` is the layout after `apply`.
	 * Case 1: FLIP on full ⇄ detail. Reduced motion: apply at once.
	 */
	let chain = Promise.resolve();

	async function runLayoutChange(to: LayoutSnap, apply: () => void, from?: LayoutSnap) {
		const run = chain.then(() => runLayoutNow(to, apply, from));
		chain = run.catch(() => undefined);
		return run;
	}

	async function runLayoutNow(to: LayoutSnap, apply: () => void, from?: LayoutSnap) {
		const start =
			from ??
			layoutFromFlags({
				chat: !!pageEl.value?.classList.contains('view-chat'),
				map: !!pageEl.value?.classList.contains('view-map'),
				detail: !!pageEl.value?.classList.contains('result-detail'),
			});
		const same = start.result === to.result && start.left === to.left && start.right === to.right;
		if (same) {
			apply();
			return;
		}
		if (mediaMatches(REDUCE_QUERY)) {
			apply();
			await nextTick();
			return;
		}
		if (!mediaMatches(CASE2_QUERY)) {
			const flip =
				(start.result === 'full' && to.result === 'half' && to.right === 'detail') ||
				(start.result === 'half' && start.right === 'detail' && to.result === 'full');
			if (!flip) {
				apply();
				await nextTick();
				return;
			}
			flipToken += 1;
			const token = flipToken;
			const measured = measureItems();
			animating.value = measured.length > 0;
			apply();
			await nextTick();
			if (measured.length) {
				await playFlip(measured, token);
			} else {
				animating.value = false;
			}
			return;
		}
		await runCase2(start, to, apply);
	}

	return { animating, runLayoutChange };
}
