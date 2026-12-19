<template>
	<div>
		<PageHeader :model="header" />
		<nav class="nav" aria-label="navigation">
			<Breadcrumb :geo="geo" prefix="property/sitemap" />
		</nav>
		<Sitemap :title="title" :groups="groups" />
		<PageFooter v-if="footer" :model="footer" />
	</div>
</template>

<script setup lang="ts">
import { computed, onMounted, watch } from 'vue';
import { useRoute } from 'vue-router';
import { usePropertyStore } from '../store';
import Breadcrumb from '../components/Breadcrumb.vue';
import PageHeader from '../components/PageHeader.vue';
import PageFooter from './PageFooter.vue';
import Sitemap from '../components/Sitemap.vue';
import { headerMock } from '../components/headerModel';

const store = usePropertyStore();
const route = useRoute();
const title = computed(() => store.title);
const header = headerMock;
const footer = computed(() => store.footer);
const groups = computed(() => store.groups);
const geo = computed(() => store.geo);
async function loadSitemap(path: string) {
	const pagePath = path.replace(/\/+$/, '') || '/';
	const apiPath = pagePath === '/property' ? '/property/sitemap' : pagePath;
	const ui = await store.loadPage(`/api${apiPath}`);
	if (!ui || route.path !== path) {
		return;
	}
	document.title = ui.seo?.title ?? document.title;
}

watch(
	() => route.path,
	(path, previous) => {
		if (path !== previous) {
			void loadSitemap(path);
		}
	},
);

// Coming from search: the store holds results, not states.
onMounted(() => {
	if (!store.groups.length) {
		void loadSitemap(route.path);
	}
});
</script>
