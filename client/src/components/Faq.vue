<template>
	<section
		v-if="items?.length && shown"
		class="faq grid grid-xs-1"
		:class="{ reveal: revealing, grow: growing }"
		@animationend.self="onRevealed"
	>
		<h2 class="f4 text-bold">Frequently asked questions</h2>
		<dl
			v-for="(item, index) in items"
			:key="item.q"
			class="faq-item"
			:class="{ shown: open[item.q] }"
		>
			<dt>
				<button
					type="button"
					class="faq-question text-bold"
					:aria-expanded="!!open[item.q]"
					:aria-controls="`${id}-${index}`"
					@click="toggle(item.q)"
				>
					<span>{{ item.q }}</span>
					<i class="icon-caret-left" aria-hidden="true"></i>
				</button>
			</dt>
			<dd :id="`${id}-${index}`" class="faq-answer">
				<div>{{ item.a }}</div>
			</dd>
		</dl>
	</section>
</template>

<script setup lang="ts">
import { reactive, useId } from 'vue';
import { useSectionReveal } from './sectionReveal';

/** Question and answer pairs. Hidden when there are none. Each answer starts collapsed. */
const props = defineProps<{
	items?: { q: string; a: string }[] | null;
}>();

// Items arriving after mount (lazy market) fly in through the shared queue; SSR items show at once.
const { shown, revealing, growing, onRevealed } = useSectionReveal(
	() => !props.items?.length,
	() => !!props.items?.length,
);

// Unique per instance (SSR-safe), for `aria-controls`.
const id = useId();
const open = reactive<Record<string, boolean>>({});

function toggle(question: string) {
	open[question] = !open[question];
}
</script>
