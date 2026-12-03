<template>
	<div class="section more detail-more" :class="state">
		<div class="skeleton"></div>
		<section v-if="more?.schools" class="grid grid-xs-1">
			<h2 class="f4 text-bold">Schools that serve this home</h2>
			<List :model="more.schools" />
		</section>
		<section v-if="more?.places" class="grid grid-xs-1">
			<h2 class="f4 text-bold">Nearby places</h2>
			<div v-tab="0" class="flex wrap">
				<button
					v-for="(place, index) in more.places"
					:key="place.title"
					type="button"
					class="tab default"
					:data-target="`place-${index}`"
				>
					{{ place.title }}
				</button>
			</div>
			<List
				v-for="(place, index) in more.places"
				:key="place.title"
				:data-id="`place-${index}`"
				:model="place.list"
			/>
		</section>
		<Market v-if="more?.market" :model="more.market" />
		<section v-if="more?.forSale" class="grid grid-xs-1">
			<h2 class="f4 text-bold">Nearby homes for sale</h2>
			<ul class="flex scroll-x">
				<li v-for="item in more.forSale" :key="item.id">
					<Article :model="item" />
				</li>
			</ul>
		</section>
		<section v-if="more?.sold" class="grid grid-xs-1">
			<h2 class="f4 text-bold">Recently sold nearby</h2>
			<ul class="flex scroll-x">
				<li v-for="item in more.sold" :key="item.id">
					<Article :model="item" />
				</li>
			</ul>
		</section>
		<p class="more-empty">No nearby information for this home yet.</p>
		<p class="more-error">
			Nearby information could not load.
			<button type="button" class="btn" @click="emit('retry')">Try again</button>
		</p>
	</div>
</template>

<script setup lang="ts">
import Article from '../components/Article.vue';
import List from '../components/List.vue';
import tab from '../directives/tab';
import Market from './Market.vue';
import type { MoreModel, MoreState } from '../store';

/** Open listing's below-fold sections: schools, places, market, nearby for sale and sold. */
defineProps<{
	more: MoreModel | null;
	state: MoreState;
}>();

const emit = defineEmits<{
	retry: [];
}>();

const vTab = tab;
</script>
