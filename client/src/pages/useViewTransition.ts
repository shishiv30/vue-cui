import { nextTick, ref, type Ref } from 'vue';

export type PropertyView = 'grid' | 'detail' | 'map';

export const VIEW_FLIP_MS = 500;

type ItemRect = { item: HTMLElement; top: number; left: number };

function setMotion(el: HTMLElement, transition: string, transform: string) {
	el.style.transition = transition;
	el.style.transform = transform;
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

/**
 * Grid ⇄ detail switch on the property page: the result cards FLIP to their new place,
 * and the detail body flies in from (or out to) the right.
 * CSS states: `.view-animating` while cards move, `.detail-leaving` while the body flies out.
 */
export function useViewTransition(pageEl: Ref<HTMLElement | null>, view: Ref<PropertyView>) {
	const animating = ref(false);
	const leaving = ref(false);
	let flipToken = 0;
	let flyToken = 0;

	const resultItems = () =>
		Array.from(pageEl.value?.querySelectorAll<HTMLElement>('section.result li.item') ?? []);
	const detailBody = () => pageEl.value?.querySelector<HTMLElement>('.detail-body') ?? null;

	function measureItems(): ItemRect[] {
		return resultItems()
			.map((item) => {
				setMotion(item, '', '');
				const rect = item.getBoundingClientRect();
				return { item, top: rect.top, left: rect.left, visible: rect.width > 0 && rect.height > 0 };
			})
			.filter((entry) => entry.visible);
	}

	function endFlip(token: number, from: ItemRect[]) {
		if (token !== flipToken) {
			return;
		}
		flipToken += 1;
		from.forEach(({ item }) => setMotion(item, '', ''));
		animating.value = false;
	}

	function playFlip(from: ItemRect[], token: number) {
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
			endFlip(token, from);
			return;
		}
		requestAnimationFrame(() => {
			if (token !== flipToken) {
				return;
			}
			moves.forEach(({ item }) => setMotion(item, '', ''));
			onTransformEnd(
				moves.map(({ item }) => item),
				() => endFlip(token, from),
			);
		});
	}

	// Pin the body where it starts; playFly releases it so the CSS transition runs.
	function beginFly(from: PropertyView, target: 'detail' | 'grid') {
		flyToken += 1;
		const body = detailBody();
		leaving.value = !!body && from === 'detail' && target === 'grid';
		if (body) {
			setMotion(body, 'none', target === 'grid' ? 'translateX(0)' : 'translateX(100%)');
		}
	}

	function playFly(target: 'detail' | 'grid') {
		const token = flyToken;
		const body = detailBody();
		if (!body || !body.style.transform) {
			return;
		}
		requestAnimationFrame(() => {
			if (token !== flyToken) {
				return;
			}
			setMotion(body, '', '');
			if (target === 'grid') {
				onTransformEnd([body], () => {
					if (token === flyToken) {
						leaving.value = false;
					}
				});
			}
		});
	}

	async function applyView(next: PropertyView) {
		const prev = view.value;
		if (prev === next) {
			return;
		}
		if ((prev === 'grid' && next === 'detail') || (prev === 'detail' && next === 'grid')) {
			flipToken += 1;
			const token = flipToken;
			const from = measureItems();
			animating.value = from.length > 0;
			beginFly(prev, next);
			view.value = next;
			await nextTick();
			if (from.length) {
				playFlip(from, token);
			}
			playFly(next);
			return;
		}
		leaving.value = false;
		animating.value = false;
		view.value = next;
	}

	return { animating, leaving, applyView };
}
