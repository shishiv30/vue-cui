<template>
	<aside v-if="market || nearby.length || moreUrl" class="geo-info fixed">
		<Market v-if="market" :model="market" />
		<LinkGroups :groups="nearby" />
		<section v-if="moreUrl" class="section more schools" :class="state">
			<h2 class="f4 text-bold">Top-rated public schools</h2>
			<div class="skeleton"></div>
			<List v-if="schools" :model="schools" />
			<p class="more-empty">No school ratings for this area yet.</p>
			<p class="more-error">
				Schools could not load.
				<button type="button" class="btn" @click="emit('retry')">Try again</button>
			</p>
		</section>
	</aside>
</template>

<script setup lang="ts">
import List from '../components/List.vue';
import type { ListUiModel } from '../components/listModel';
import LinkGroups from './LinkGroups.vue';
import Market from './Market.vue';
import type { LinkGroup, MarketModel, MoreState } from '../store';

/** Search-page aside: market, nearby links, and top-rated schools. */
defineProps<{
	market: MarketModel | null;
	nearby: LinkGroup[];
	moreUrl: string | null;
	schools?: ListUiModel | null;
	state: MoreState;
}>();

const emit = defineEmits<{
	retry: [];
}>();
</script>
