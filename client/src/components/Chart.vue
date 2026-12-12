<template>
	<figure ref="rootEl" class="chart" :class="`chart-${model.type}`">
		<svg
			class="chart-svg"
			:viewBox="`0 0 ${layout.width} ${layout.height}`"
			role="img"
			:aria-label="model.title || 'Chart'"
		>
			<g class="chart-grid">
				<g v-for="tick in layout.ticks" :key="tick.value" class="chart-tick">
					<line :x1="layout.plot.x" :x2="layout.plot.x + layout.plot.w" :y1="tick.y" :y2="tick.y" />
					<text :x="layout.plot.x - 6" :y="tick.y" text-anchor="end" dominant-baseline="middle">
						{{ tick.label }}
					</text>
				</g>
			</g>
			<g class="chart-xaxis">
				<text
					v-for="item in layout.xLabels"
					:key="item.label"
					class="chart-xlabel"
					:x="item.x"
					:y="layout.plot.y + layout.plot.h + 16"
					text-anchor="middle"
				>
					{{ item.label }}
				</text>
			</g>
			<g v-for="s in layout.series" :key="s.name" class="chart-series" :class="s.theme">
				<path v-if="s.path" class="chart-line" :d="s.path" />
				<g v-for="p in s.points" :key="p.label" class="chart-point">
					<title>{{ s.name }} · {{ p.label }}: {{ p.text }}</title>
					<rect v-if="p.bw" class="chart-bar" :x="p.bx" :y="p.y" :width="p.bw" :height="p.bh" />
					<circle v-else class="chart-dot" :cx="p.x" :cy="p.y" r="3.5" />
					<text class="chart-value" :x="p.x" :y="p.y - 8" text-anchor="middle">{{ p.text }}</text>
				</g>
			</g>
		</svg>
		<figcaption v-if="model.series.length" class="chart-legend">
			<span v-for="s in layout.series" :key="s.name" class="chart-legend-item" :class="s.theme">
				<i class="chart-swatch"></i>{{ s.name }}
			</span>
		</figcaption>
	</figure>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue';
import { emitPhase } from './emitPhase';
import { buildChartLayout, type ChartUiModel } from './chartModel';

const props = defineProps<{
	model: ChartUiModel;
}>();

const rootEl = ref<HTMLElement | null>(null);
const layout = computed(() => buildChartLayout(props.model));

onMounted(() => {
	emitPhase('init', 'chart', rootEl.value);
	emitPhase('initialed', 'chart', rootEl.value);
	emitPhase('render', 'chart', rootEl.value);
	emitPhase('rendered', 'chart', rootEl.value);
});

onBeforeUnmount(() => {
	emitPhase('destroy', 'chart', rootEl.value);
	emitPhase('destroyed', 'chart', rootEl.value);
});
</script>
