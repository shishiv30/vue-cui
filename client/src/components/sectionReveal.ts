import { getCurrentInstance, onBeforeUnmount, ref, watch } from 'vue';

/**
 * One section reveal (fly-in) at a time, page-wide. A section whose data is ready pushes a
 * message to the queue; while `isLoadingSection` is true it waits. When the running reveal ends,
 * the flag turns false and the next message is consumed.
 */
type RevealMessage = () => void;

const queue: RevealMessage[] = [];
let isLoadingSection = false;

/** Longest a reveal may hold the queue (no `animationend`, e.g. reduced motion). */
const REVEAL_TIMEOUT_MS = 1500;

/** Built once on the client; null on the server. */
const reducedMotionQuery =
	typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-motion: reduce)') : null;

function consumeNext() {
	if (isLoadingSection) {
		return;
	}
	const next = queue.shift();
	if (next) {
		isLoadingSection = true;
		next();
	}
}

function pushReveal(message: RevealMessage) {
	queue.push(message);
	consumeNext();
}

function finishReveal() {
	isLoadingSection = false;
	consumeNext();
}

/** Test helper: is a reveal running, and how many wait. */
export function revealQueueState() {
	return { isLoadingSection, waiting: queue.length };
}

/** Is the element on screen? Off screen, nobody sees a height grow, but it moves what is below. */
function inViewport(el: Element | null | undefined) {
	if (!el?.getBoundingClientRect) {
		return false;
	}
	const rect = el.getBoundingClientRect();
	return rect.bottom > 0 && rect.top < window.innerHeight;
}

/**
 * For a lazy section: `shown` turns true when its turn in the queue comes, after `loading`
 * ends. `revealing` is true while its fly-in runs; call `onRevealed` from `animationend`.
 * `growing` is true too when the section is on screen at its turn: CSS then grows its height
 * first. Off screen it takes its height at once (one layout jump, no per-frame push below).
 * Ready at setup (SSR data) → shown at once, no animation, no queue.
 */
export function useSectionReveal(loading: () => boolean | undefined, hasContent: () => boolean) {
	const shown = ref(!loading());
	const revealing = ref(false);
	const growing = ref(false);
	const instance = getCurrentInstance();
	let timer: ReturnType<typeof setTimeout> | undefined;
	let message: RevealMessage | null = null;

	function onRevealed() {
		if (!revealing.value) {
			return;
		}
		clearTimeout(timer);
		revealing.value = false;
		growing.value = false;
		finishReveal();
	}

	watch(loading, (isLoading) => {
		if (isLoading) {
			shown.value = false;
			return;
		}
		// Nothing to show (empty section) → no turn in the queue.
		if (shown.value || message || !hasContent()) {
			return;
		}
		message = () => {
			message = null;
			if (loading() || !hasContent()) {
				finishReveal();
				return;
			}
			shown.value = true;
			revealing.value = true;
			growing.value = inViewport(instance?.proxy?.$el);
			// Reduced motion: no animation runs, so the turn ends at once.
			timer = setTimeout(onRevealed, reducedMotionQuery?.matches ? 0 : REVEAL_TIMEOUT_MS);
		};
		pushReveal(message);
	});

	onBeforeUnmount(() => {
		if (message) {
			queue.splice(queue.indexOf(message), 1);
		}
		onRevealed();
	});

	return { shown, revealing, growing, onRevealed };
}
