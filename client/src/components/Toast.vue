<template>
	<TransitionGroup tag="div" name="toast" class="toast-list" aria-live="polite">
		<button
			v-for="item in toasts"
			:key="item.id"
			type="button"
			class="toast"
			:class="{ copied: item.copied }"
			:style="{ '--toast-ms': `${item.ms}ms` }"
			title="Click to copy"
			@click="copy(item)"
		>
			<span class="toast-text">{{ item.text }}</span>
			<span class="toast-hint">{{ item.copied ? 'Copied' : 'Click to copy' }}</span>
		</button>
	</TransitionGroup>
</template>

<script setup lang="ts">
import { toasts, type ToastItem } from './toastModel';

/** Click: copy the info text; the toast stays until its own timer ends. */
function copy(item: ToastItem) {
	if (!navigator.clipboard) return;
	navigator.clipboard
		.writeText(item.text)
		.then(() => (item.copied = true))
		.catch(() => {});
}
</script>
