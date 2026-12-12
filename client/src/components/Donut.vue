<template>
	<figure ref="rootEl" class="donut">
		<div class="donut-box">
			<svg
				class="donut-svg"
				viewBox="0 0 100 100"
				role="img"
				:aria-label="model.title || 'Donut chart'"
			>
				<path v-for="arc in arcs" :key="arc.label" class="donut-arc" :class="arc.theme" :d="arc.d">
					<title>{{ arc.label }}: {{ arc.value }} ({{ percent(arc.share) }})</title>
				</path>
			</svg>
			<div class="donut-center">
				<strong class="donut-text">{{ centerText }}</strong>
				<span v-if="model.centerLabel" class="donut-label">{{ model.centerLabel }}</span>
			</div>
		</div>
		<figcaption class="donut-legend">
			<span v-for="arc in arcs" :key="arc.label" class="donut-legend-item" :class="arc.theme">
				<i class="donut-swatch"></i>{{ arc.label }}
				<b>{{ percent(arc.share) }}</b>
			</span>
		</figcaption>
	</figure>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue';
import { emitPhase } from './emitPhase';
import { buildDonutArcs, donutTotal, type DonutUiModel } from './donutModel';
import { formatValue } from './chartModel';

const props = defineProps<{
	model: DonutUiModel;
}>();

const rootEl = ref<HTMLElement | null>(null);
const arcs = computed(() => buildDonutArcs(props.model));
const centerText = computed(
	() => props.model.centerText ?? formatValue(donutTotal(props.model.segments)),
);

function percent(share: number) {
	return `${Math.round(share * 1000) / 10}%`;
}

onMounted(() => {
	emitPhase('init', 'donut', rootEl.value);
	emitPhase('initialed', 'donut', rootEl.value);
	emitPhase('render', 'donut', rootEl.value);
	emitPhase('rendered', 'donut', rootEl.value);
});

onBeforeUnmount(() => {
	emitPhase('destroy', 'donut', rootEl.value);
	emitPhase('destroyed', 'donut', rootEl.value);
});
</script>
