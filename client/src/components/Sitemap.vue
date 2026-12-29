<template>
	<h1 class="f3 text-bold text-center">{{ title }}</h1>
	<section class="section grid grid-xs-1 fixed">
		<template v-for="(group, groupIndex) in groups" :key="groupIndex">
			<h2 v-if="group.title" class="f4 text-bold">{{ group.title }}</h2>
			<ul v-if="group.links.length" class="sitemap-links">
				<li v-for="(link, linkIndex) in group.links" :key="linkIndex">
					<a class="link" :href="link.href">{{ link.text }}</a>
					<a v-if="link.extra" class="link f7 m-l-1" :href="link.extra.href">{{link.extra.text }}</a>
				</li>
			</ul>
		</template>
	</section>
</template>

<script setup lang="ts">
import type { LinkGroup } from '../store';

defineProps<{
	title: string;
	groups: LinkGroup[];
}>();
</script>
