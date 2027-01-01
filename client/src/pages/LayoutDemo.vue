<!-- Test page (/layout): placeholders under the real Property.scss grid, to watch mode switches. -->
<template>
	<div ref="pageEl" :class="pageClass">
		<header class="header sticky"><div class="placeholder">header</div></header>
		<nav class="nav">
			<button class="btn small" type="button" @click="hasDetail ? closeDetail() : openDetail(1)">
				{{ hasDetail ? 'List' : 'Detail' }}
			</button>
			<button class="btn small" type="button" @click="toggleMap">
				{{ showMap && !chatOpen ? 'Grid' : 'Map' }}
			</button>
			<button class="btn small" type="button" :disabled="chatOpen" @click="openChat">Chat</button>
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
import { computed, ref } from 'vue';
import { usePropertyLayout } from './usePropertyLayout';
import type { PropertyView } from './useViewTransition';

// The state and switches below mirror Property.vue, without the router and the data.
const ITEMS = Array.from({ length: 50 }, (_, index) => index + 1);

const pageEl = ref<HTMLElement | null>(null);
const view = ref<PropertyView>('grid');
const hasDetail = ref(false);
const selected = ref(0);
// The list view a listing closes to (Property.vue keeps this in the url).
let returnView: PropertyView = 'grid';

const {
	chatOpen,
	detailMap,
	showMap,
	inDetail,
	pageStatus,
	snap,
	switchLayout,
	besideMap,
	openChat,
	closeDetailMap: closeDetailMapLayout,
} = usePropertyLayout(pageEl, view, hasDetail);

const pageClass = computed(() => ({
	...pageStatus.value,
	'page-layout': true,
}));

function openDetail(item: number) {
	selected.value = item;
	if (view.value === 'detail' && hasDetail.value) {
		return;
	}
	returnView = view.value === 'detail' ? returnView : view.value;
	const keepMap = besideMap() || detailMap.value;
	void switchLayout(snap({ detail: true, map: keepMap, chat: chatOpen.value }), () => {
		hasDetail.value = true;
		if (besideMap()) {
			detailMap.value = true;
		}
		view.value = 'detail';
	});
}

function closeDetail() {
	const nextMap = detailMap.value;
	void switchLayout(snap({ detail: false, map: nextMap, chat: chatOpen.value }), () => {
		hasDetail.value = false;
		view.value = nextMap ? 'map' : returnView;
	});
}

function closeDetailMap() {
	closeDetailMapLayout(() => {
		returnView = 'grid';
	});
}

function toggleMap() {
	const open = chatOpen.value || !showMap.value;
	if (!inDetail.value) {
		void switchLayout(snap({ chat: false, map: open, detail: false }), () => {
			chatOpen.value = false;
			view.value = open ? 'map' : 'grid';
		});
		return;
	}
	if (open) {
		void switchLayout(snap({ chat: false, map: true, detail: true }), () => {
			chatOpen.value = false;
			detailMap.value = true;
		});
		return;
	}
	void switchLayout(snap({ chat: false, map: false, detail: true }), () => {
		chatOpen.value = false;
		detailMap.value = false;
		returnView = 'grid';
	});
}

// The X buttons of the property page, top panel first: chat, detail map, detail, map.
function close() {
	if (chatOpen.value) {
		if (inDetail.value) {
			void switchLayout(snap({ chat: false, map: false, detail: true }), () => {
				chatOpen.value = false;
				detailMap.value = false;
				returnView = 'grid';
			});
			return;
		}
		if (view.value === 'map') {
			void switchLayout(snap({ chat: false, map: false, detail: false }), () => {
				chatOpen.value = false;
				view.value = 'grid';
			});
			return;
		}
		void switchLayout(snap({ chat: false }), () => {
			chatOpen.value = false;
		});
		return;
	}
	if (inDetail.value && detailMap.value) {
		closeDetailMap();
		return;
	}
	if (hasDetail.value) {
		closeDetail();
		return;
	}
	if (view.value === 'map') {
		void switchLayout(snap({ map: false, detail: false }), () => {
			view.value = 'grid';
		});
	}
}
</script>
