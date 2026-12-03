<template>
	<div v-if="links.length" class="breadcrumb">
		<ul>
			<li v-for="(link, index) in links" :key="index">
				<span v-if="!link.href">{{ link.text }}</span>
				<a v-else :href="link.href">{{ link.text }}</a>
			</li>
		</ul>
	</div>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import { getBreadcrumbByGeo } from '../../../helpers/geo';

const props = defineProps<{
	geo: Record<string, unknown> | null;
	/** Path under the site root, without a leading slash. `property` or `property/sitemap`. */
	prefix: string;
}>();

const links = computed(() => {
	const base = `/${props.prefix.replace(/^\/+|\/+$/g, '')}`;
	const items = getBreadcrumbByGeo(props.geo, base).links.map((link) => ({ ...link }));
	const current = items[items.length - 1];
	if (items.length > 1 && current) {
		delete current.href;
	}
	return items;
});
</script>
