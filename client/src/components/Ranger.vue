<template>
	<div class="group-btn ranger" role="group" aria-label="Pick a range">
		<button type="button" :class="{ active: any }" :aria-pressed="any" @click="reset">Any</button>
		<button
			v-for="n in numbers"
			:key="n"
			type="button"
			:class="{ active: rangerActive(modelValue, n, maxNumber) }"
			:aria-pressed="rangerActive(modelValue, n, maxNumber)"
			@click="selectNumber(n)"
		>
			{{ n === maxNumber ? `${n}+` : n }}
		</button>
	</div>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { pickRanger, rangerActive, type RangerPair } from './rangerModel';

const props = withDefaults(defineProps<{ max?: number | string }>(), { max: 5 });

const modelValue = defineModel<RangerPair>({ default: () => ['', ''] });

const maxNumber = computed(() => Math.max(1, Number(props.max) || 5));
const numbers = computed(() => Array.from({ length: maxNumber.value }, (_, i) => i + 1));
const any = computed(() => modelValue.value[0] === '' && modelValue.value[1] === '');

// The previous click: the next click picks the range between it and the new number.
const last = ref<number | null>(null);

watch(any, (empty) => {
	if (empty) last.value = null;
});

function selectNumber(n: number) {
	const next = pickRanger(last.value, n, maxNumber.value);
	last.value = next.last;
	modelValue.value = next.pair;
}

function reset() {
	last.value = null;
	modelValue.value = ['', ''];
}
</script>
