import { ref } from 'vue';

/** One toast: info text, shown for `ms`, click copies the text. */
export type ToastItem = { id: number; text: string; ms: number; copied: boolean };

export const TOAST_MS = 5000;

/** Toasts on screen (newest last). One `<Toast />` in the app renders them. Client only. */
export const toasts = ref<ToastItem[]>([]);
let next = 0;

/** Show an info toast; it flies in from the top and fades out after `ms`. */
export function showToast(text: string, ms = TOAST_MS) {
	if (typeof window === 'undefined' || !text) return;
	const item: ToastItem = { id: ++next, text, ms, copied: false };
	toasts.value = [...toasts.value.filter((t) => t.text !== text), item];
	setTimeout(() => closeToast(item.id), ms);
}

export function closeToast(id: number) {
	toasts.value = toasts.value.filter((t) => t.id !== id);
}
