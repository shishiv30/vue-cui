<template>
	<section class="section market grid grid-xs-1">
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
				<a class="btn pill" :href="link.href">{{ link.text }}</a>
			</li>
		</ul>
		<h3 class="f5 text-bold">Frequently asked questions</h3>
		<details v-for="item in model.faq" :key="item.q" class="panel outline">
			<summary class="text-bold">{{ item.q }}</summary>
			<p>{{ item.a }}</p>
		</details>
	</section>
</template>

<script setup lang="ts">
import type { MarketModel } from '../store';

/** Market tiles, "Under $X" search links and FAQ. Used on search (DS-14), detail and trends. */
defineProps<{
	model: MarketModel;
	/** Trends page: the title is the page H1. */
	h1?: boolean;
}>();
</script>
