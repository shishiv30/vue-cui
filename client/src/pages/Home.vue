<template>
	<div class="page-home">
		<PageHeader :model="header" />
		<main>
			<section class="section inline major bg home-hero">
				<div class="fixed fixed-max-xs flex vertical center middle">
					<h1 class="f1 text-bold text-center">{{ text.hero.title }}</h1>
					<p class="text-center">{{ text.hero.text }}</p>
					<div class="input">
						<input
							v-model="search"
							v-autocomplete="searchSource"
							type="search"
							:placeholder="text.hero.placeholder"
							:aria-label="text.hero.placeholder"
							autocomplete="off"
							@autocomplete-select="goToGeo"
						/>
					</div>
				</div>
			</section>
			<section class="section fixed grid grid-xs-1 grid-md-3">
				<div v-for="block in text.blocks" :key="block.title" class="panel outline">
					<i :class="[block.icon, 'f3']" aria-hidden="true"></i>
					<h2 class="f4 text-bold">{{ block.title }}</h2>
					<p>{{ block.text }}</p>
				</div>
			</section>
			<section class="section fixed grid grid-xs-1">
				<h2 class="f4 text-bold">{{ text.guides.title }}</h2>
				<ul class="grid grid-xs-1 grid-md-3">
					<li v-for="guide in text.guides.items" :key="guide.href" class="panel outline">
						<a class="link text-bold" :href="guide.href">{{ guide.title }}</a>
						<p>{{ guide.text }}</p>
					</li>
				</ul>
			</section>
			<div class="fixed">
				<LinkGroups :groups="groups" />
			</div>
		</main>
		<PageFooter v-if="footer" :model="footer" />
	</div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { useRouter } from 'vue-router';
import { usePropertyStore } from '../store';
import PageHeader from '../components/PageHeader.vue';
import { headerMock } from '../components/headerModel';
import vAutocomplete from '../directives/autocomplete';
import type { AutocompleteOptions } from '../directives/autocomplete';
import { getPathByGeo } from '../../../helpers/geo';
import { searchCanonicalPath } from '../../../helpers/routes/propertySpaRoutes.js';
import text from '../../../data/comps/home.js';
import LinkGroups from './LinkGroups.vue';
import PageFooter from './PageFooter.vue';

const store = usePropertyStore();
const router = useRouter();
const header = headerMock;
const footer = computed(() => store.footer);
const groups = computed(() => store.groups);
const search = ref('');

type GeoItem = Record<string, string>;

/** Same source and label as the header search (`/api/geo`). */
const searchSource: AutocompleteOptions = {
	source: '/api/geo',
	label: (item) => {
		const geo = item as GeoItem;
		return [...new Set([geo[geo.type], geo.state].filter(Boolean))].join(', ');
	},
};

function goToGeo(e: Event) {
	const path = getPathByGeo((e as CustomEvent<GeoItem>).detail);
	if (path) {
		void router.push(searchCanonicalPath(path));
	}
}

// In-app navigation to `/`: the store holds another page's state.
onMounted(async () => {
	if (store.kind !== 'home') {
		const ui = await store.loadPage('/api/home');
		document.title = ui?.seo?.title ?? document.title;
	}
});
</script>
