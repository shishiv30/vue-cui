<template>
	<div class="page-trends">
		<PageHeader :model="header" />
		<nav v-if="breadcrumbLinks.length" class="breadcrumb" aria-label="breadcrumb">
			<ul>
				<li v-for="(link, index) in breadcrumbLinks" :key="index">
					<span v-if="!link.href">{{ link.text }}</span>
					<a v-else :href="link.href">{{ link.text }}</a>
				</li>
			</ul>
		</nav>
		<main class="fixed">
			<GeoMarket v-if="market" :model="market" h1 />
			<Faq v-if="market" :items="market.faq" />
			<h1 v-else class="f2 text-bold">{{ title }}</h1>
			<section v-for="block in trends" :key="block.title" class="section trends grid grid-xs-1">
				<h2 class="f4 text-bold">{{ block.title }}</h2>
				<div v-for="line in block.lines" :key="line.label" class="panel outline">
					<h3 class="f5 text-bold">{{ line.label }}</h3>
					<dl class="dict trend">
						<template v-for="row in line.rows" :key="row.month">
							<dt>{{ row.month }}</dt>
							<dd :style="{ '--trend-width': `${row.percent}%` }">{{ row.value }}</dd>
						</template>
					</dl>
				</div>
			</section>
			<LinkGroups :groups="nearby" />
		</main>
		<PageFooter v-if="footer" :model="footer" />
	</div>
</template>

<script setup lang="ts">
import { computed, onMounted, watch } from 'vue';
import { useRoute } from 'vue-router';
import { usePropertyStore } from '../store';
import PageHeader from '../components/PageHeader.vue';
import { headerMock } from '../components/headerModel';
import LinkGroups from './LinkGroups.vue';
import Faq from '../components/Faq.vue';
import GeoMarket from '../components/GeoMarket.vue';
import PageFooter from './PageFooter.vue';

/** Market trends: tiles (GeoMarket), 6-month CSS bars per metric and geo, nearby cities. */
const store = usePropertyStore();
const route = useRoute();
const header = headerMock;
const title = computed(() => store.title);
const footer = computed(() => store.footer);
const market = computed(() => store.market);
const trends = computed(() => store.trends ?? []);
const nearby = computed(() => store.nearby);
const breadcrumbLinks = computed(() => store.breadcrumb?.links ?? []);

async function loadTrends(path: string) {
	const ui = await store.loadPage(`/api${path}`);
	if (ui && route.path === path) {
		document.title = ui.seo?.title ?? document.title;
	}
}

watch(
	() => route.path,
	(path, previous) => {
		if (path !== previous) {
			void loadTrends(path);
		}
	},
);

// In-app navigation from another page: the store holds that page's state.
onMounted(() => {
	if (store.kind !== 'trends') {
		void loadTrends(route.path);
	}
});
</script>
