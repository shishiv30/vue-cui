<template>
	<section v-for="group in groups" :key="group.title" class="section grid grid-xs-1">
		<h2 class="f4 text-bold">{{ group.title }}</h2>
		<ul class="grid grid-xs-2 grid-sm-3 grid-md-4">
			<li v-for="link in group.links" :key="link.href">
				<a class="link" :href="link.href">{{ link.text }}</a>
			</li>
		</ul>
	</section>
</template>

<script setup lang="ts">
import type { LinkGroup } from '../store';

/** Titled link lists under one page H1 (Home groups, search "nearby" links). */
defineProps<{
	groups: LinkGroup[];
}>();
</script>
