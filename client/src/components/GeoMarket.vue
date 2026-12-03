<template>
	<GeoSection
		class="geo-market"
		:loading="loading"
		:has-content="!!model"
		@visible="emit('visible')"
	>
		<template v-if="model">
			<component :is="h1 ? 'h1' : 'h2'" :class="h1 ? 'f2 text-bold' : 'f4 text-bold'">
				{{ model.title }}
			</component>
			<p class="f6">Median values, {{ model.month }}</p>
			<ul class="grid grid-xs-2 grid-md-4">
				<li v-for="tile in model.tiles" :key="tile.label" class="panel outline">
					<div class="f6">{{ tile.label }}</div>
					<div class="f3 text-bold">{{ tile.value }}</div>
				</li>
			</ul>
			<ul class="flex wrap">
				<li v-for="link in model.priceLinks" :key="link.href">
					<a class="btn small" :href="link.href">{{ link.text }}</a>
				</li>
			</ul>
		</template>
	</GeoSection>
</template>

<script setup lang="ts">
import GeoSection from './GeoSection.vue';
import type { MarketModel } from '../store';

/**
 * Market tiles and "Under $X" search links of a city / zipcode / county / neighborhood.
 * Lazy in the aside and the detail (`visible`: see GeoSection); SSR with `h1` on trends.
 */
defineProps<{
	model?: MarketModel | null;
	loading?: boolean;
	/** Trends page: the title is the page H1. */
	h1?: boolean;
}>();
const emit = defineEmits<{ visible: [] }>();
</script>
