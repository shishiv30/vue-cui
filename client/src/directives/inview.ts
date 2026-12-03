import type { Directive } from 'vue';

/**
 * `v-inview="callback"`: calls `callback` once, the first time the element comes within 200px
 * of the viewport. One shared observer. No IntersectionObserver → called on mount.
 */
type InviewCallback = () => void;

const callbacks = new WeakMap<Element, InviewCallback>();
let observer: IntersectionObserver | null = null;

function ensureObserver() {
	if (observer || typeof IntersectionObserver === 'undefined') {
		return observer;
	}
	observer = new IntersectionObserver(
		(entries) => {
			entries.forEach((entry) => {
				if (!entry.isIntersecting) {
					return;
				}
				const callback = callbacks.get(entry.target);
				unbind(entry.target);
				callback?.();
			});
		},
		{ rootMargin: '200px 0px' },
	);
	return observer;
}

function unbind(el: Element) {
	observer?.unobserve(el);
	callbacks.delete(el);
}

function bind(el: Element, callback: InviewCallback | undefined) {
	if (!callback) {
		return;
	}
	const io = ensureObserver();
	if (!io) {
		callback();
		return;
	}
	callbacks.set(el, callback);
	io.observe(el);
}

const inview: Directive<Element, InviewCallback | undefined> = {
	mounted(el, binding) {
		bind(el, binding.value);
	},
	updated(el, binding) {
		if (binding.value === binding.oldValue) {
			return;
		}
		// Off → stop watching; on again (e.g. a new listing) → re-arm.
		unbind(el);
		bind(el, binding.value);
	},
	unmounted(el) {
		unbind(el);
	},
};

export default inview;
