<!-- Test page (/layout): placeholders under the real Property.scss grid, to watch mode switches. -->
<template>
	<div ref="pageEl" :class="pageStatus">
		<header class="header sticky"><div class="placeholder">header</div></header>
		<nav class="nav">
			<button class="btn small" type="button" @click="hasDetail ? closeDetail() : openDetail(1)">
				{{ hasDetail ? 'List' : 'Detail' }}
			</button>
			<button class="btn small" type="button" @click="toggleMap">
				{{ showMap && !chatOpen ? 'Grid' : 'Map' }}
			</button>
			<button class="btn small" type="button" :disabled="chatOpen" @click="chatOpen = true">
				Chat
			</button>
			<button class="btn small" type="button" @click="close">Close</button>
		</nav>
		<div v-if="!chatOpen && showMap" class="map result-map">
			<div class="placeholder">map</div>
		</div>
		<div v-if="chatOpen" class="geo-merge result-chat">
			<div class="placeholder">chat</div>
		</div>
		<main v-if="hasDetail" class="detail">
			<div class="placeholder">detail {{ selected }}</div>
		</main>
		<section class="result">
			<div class="result-title"><div class="placeholder">result title</div></div>
			<div class="result-list">
				<ul>
					<li v-for="item in ITEMS" :key="item" class="item">
						<article class="article" @click="openDetail(item)">
							<div class="placeholder">{{ item }}</div>
						</article>
					</li>
				</ul>
			</div>
			<div class="result-pagination"><div class="placeholder">pagination</div></div>
		</section>
		<footer class="footer"><div class="placeholder">footer</div></footer>
	</div>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { useViewTransition, type PropertyView } from './useViewTransition';

// The state and switches below mirror Property.vue, without the router and the data.
const ITEMS = Array.from({ length: 50 }, (_, index) => index + 1);
// Same as `$case-2` in `Property.scss`.
const WIDE_QUERY = '(min-width: 960px), (orientation: landscape)';

const pageEl = ref<HTMLElement | null>(null);
const view = ref<PropertyView>('grid');
const detailMap = ref(false);
const chatOpen = ref(false);
const hasDetail = ref(false);
const selected = ref(0);
// The list view a listing closes to (Property.vue keeps this in the url).
let returnView: PropertyView = 'grid';

const { animating, applyView } = useViewTransition(pageEl, view);
const showMap = computed(() => view.value === 'map' || detailMap.value);
const inDetail = computed(() => view.value === 'detail' || hasDetail.value);
watch(inDetail, (open) => {
	if (!open) {
		detailMap.value = false;
	}
});

const pageStatus = computed(() => ({
	'page-property': true,
	'page-layout': true,
	'result-list': !hasDetail.value,
	'result-detail': hasDetail.value,
	'view-chat': chatOpen.value,
	'view-map': !chatOpen.value && showMap.value,
	'view-grid': !chatOpen.value && !showMap.value,
	'view-animating': animating.value,
}));

function openDetail(item: number) {
	selected.value = item;
	hasDetail.value = true;
	if (view.value === 'detail') {
		return;
	}
	returnView = view.value;
	if (view.value === 'map' && window.matchMedia(WIDE_QUERY).matches) {
		detailMap.value = true;
	}
	void applyView('detail');
}

function closeDetail() {
	void applyView(detailMap.value ? 'map' : returnView, () => (hasDetail.value = false));
}

function closeDetailMap() {
	detailMap.value = false;
	returnView = 'grid';
}

function toggleMap() {
	const open = chatOpen.value || !showMap.value;
	chatOpen.value = false;
	if (!inDetail.value) {
		void applyView(open ? 'map' : 'grid');
	} else if (open) {
		detailMap.value = true;
	} else {
		closeDetailMap();
	}
}

// The X buttons of the property page, top panel first: chat, detail map, detail, map.
function close() {
	if (chatOpen.value) {
		chatOpen.value = false;
		if (inDetail.value) {
			closeDetailMap();
		} else if (view.value === 'map') {
			void applyView('grid');
		}
	} else if (inDetail.value && detailMap.value) {
		closeDetailMap();
	} else if (hasDetail.value) {
		closeDetail();
	} else if (view.value === 'map') {
		void applyView('grid');
	}
}
</script>
