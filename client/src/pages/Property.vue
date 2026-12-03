<template>
	<div ref="pageEl" :class="pageClass">
		<Header :model="header" />
		<Nav v-model="filterValue" :geo="geo" :filters="filters" @change="onFilterChange" />
		<MapView
			v-if="showMap && (markers.length || boundary.length)"
			:model="mapModel"
			@marker-click="openMarkerDetail"
		/>
		<Detail
			v-if="hasDetail"
			:model="detail"
			:placeholder="detailPlaceholder"
			:reveal="detailReveal"
		>
			<a class="detail-close btn" :href="closeHref" aria-label="Close">
				<i class="icon-close" aria-hidden="true"></i>
			</a>
			<DetailMore
				v-if="detailMoreUrl"
				:more="more.detail"
				:state="moreState.detail"
				@retry="loadDetailMore(detailMoreUrl)"
			/>
		</Detail>
		<Result
			:articles="articles"
			:show-reset="filtersActive"
			:heading="heading"
			:as-heading="!detail"
			:in-detail="inDetail"
			:detail-map="detailMap"
			:marker-count="markers.length"
			:view-href="viewHref"
			:view="view"
			:show-list="!detailMap"
			@toggle-detail-map="detailMap = !detailMap"
		/>
		<Aside
			:market="market"
			:nearby="nearby"
			:more-url="moreUrl"
			:schools="more.search?.schools"
			:state="moreState.search"
			@retry="moreUrl && store.loadMore(moreUrl)"
		/>
		<PageFooter v-if="footer" :model="footer" />
	</div>
</template>

<script setup lang="ts">
import { computed, nextTick, onMounted, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { usePropertyStore } from '../store';
import Detail from '../components/Detail.vue';
import Header from '../components/Header.vue';
import Aside from './Aside.vue';
import Nav from './Nav.vue';
import PageFooter from './PageFooter.vue';
import DetailMore from './DetailMore.vue';
import { useViewTransition, VIEW_FLIP_MS, type PropertyView } from './useViewTransition';
import MapView from '../components/Map.vue';
import type { MapMarker, MapUiModel } from '../components/mapModel';
import { shortMoney } from '../../../helpers/market';
import Result from '../components/Result.vue';
import type { ArticleUiModel } from '../components/articleModel';
import type { PropertyDetailModel } from '../components/detailModel';
import {
	groupDropdownValueFromFields,
	type GroupDropdownValue,
} from '../components/groupdropdownModel';
import { getFilterByDropdown, getQueryByFilter } from '../../../helpers/filter.js';
import {
	geoPathFromPath,
	listingIdFromPath,
	matchPropertySpaRoute,
} from '../../../helpers/routes/propertySpaRoutes.js';
import { headerMock } from '../components/headerModel';
const store = usePropertyStore();
const route = useRoute();
const router = useRouter();
const detail = computed(() => store.detail);
const detailPlaceholder = ref(false);
const detailReveal = ref(false);
const header = headerMock;
const footer = computed(() => store.footer);
const articles = computed(() => store.articles);
const heading = computed(() => store.heading);
const market = computed(() => store.market);
const nearby = computed(() => store.nearby);
const moreUrl = computed(() => store.moreUrl);
const more = computed(() => store.more);
const moreState = computed(() => store.moreState);
const detailMoreUrl = computed(() => {
	const id = listingIdFromPath(route.path);
	return id ? `/api/property/detail/${encodeURIComponent(id)}/more` : null;
});

function loadDetailMore(url: string) {
	void store.loadMore(url, 'detail');
}
const filters = computed(() => store.filters);
const geo = computed(() => store.geo);

function viewFromRoute(path: string): PropertyView {
	if (listingIdFromPath(path)) {
		return 'detail';
	}
	if (matchPropertySpaRoute(path)?.id === 'map') {
		return 'map';
	}
	return 'grid';
}

const pageEl = ref<HTMLElement | null>(null);
const view = ref<PropertyView>(viewFromRoute(route.path));

const detailMap = ref(false);
// Query part of the current URL ("?..." or ""), kept across view links.
const query = computed(() => {
	const at = route.fullPath.indexOf('?');
	return at < 0 ? '' : route.fullPath.slice(at);
});
// Close the open listing: back to the search list of the same geo.
// The last search view (list or map) the user was on, so closing a listing goes back to it.
const lastSearchHref = ref('');
watch(
	() => route.fullPath,
	(fullPath) => {
		if (!listingIdFromPath(route.path)) {
			lastSearchHref.value = fullPath;
		}
	},
	{ immediate: true },
);
const closeHref = computed(() => {
	const base = route.path.replace(/\/detail_[^/]+\/?$/, '') || '/property';
	const last = lastSearchHref.value;
	const sameGeo = last.startsWith(base) && /^($|[/?])/.test(last.slice(base.length));
	return sameGeo ? last : base + query.value;
});

// Geo boundary: fetched only while the map is shown; the browser caches the response.
const boundary = ref<string[]>([]);
// Map shown: the search map view, or the map swapped in over the list beside a listing.
const showMap = computed(() => view.value === 'map' || detailMap.value);
// client only (after mount), like the other "more" data
onMounted(() =>
	watch(
		() => (showMap.value ? store.boundaryKey : null),
		async (key) => {
			if (!key) {
				boundary.value = [];
				return;
			}
			const rings = await fetch(`/api/geo-boundary/${key}`)
				.then((res) => (res.ok ? res.json() : []))
				.catch(() => []);
			// ignore a late answer for a geo the user has already left
			if (key === store.boundaryKey && showMap.value) {
				boundary.value = Array.isArray(rings) ? rings : [];
			}
		},
		{ immediate: true },
	),
);

type ListingPin = { lat: number; lng: number; price: number };

// Search map (DS-18): one pin per listing with a position; the pin card is the listing card.
const markers = computed(() =>
	articles.value.flatMap((item): MapMarker[] => {
		const { pin, ...article } = item as ArticleUiModel & { pin?: ListingPin | null };
		if (!pin) {
			return [];
		}
		return [
			{
				id: String(item.id),
				position: { lat: pin.lat, lng: pin.lng },
				title: item.title,
				label: pin.price > 0 ? shortMoney(pin.price) : undefined,
				theme: 'primary',
				article,
			},
		];
	}),
);
const mapModel = computed<MapUiModel>(() => ({
	className: 'result-map',
	fitMarkers: true,
	gestureHandling: 'greedy',
	boundaryEncoded: boundary.value,
	markers: markers.value,
}));

// A listing pin or a card in the map panel opens the listing, like its card link.
function openMarkerDetail(marker: MapMarker) {
	const href = marker.article?.href;
	if (href && href !== route.path) {
		void router.push(href + query.value);
	}
}

// Map ⇄ list on the same geo. The map URL is `/property/<state>/<slug>/@lat,lng` (center of the pins).
const viewHref = computed(() => {
	if (view.value === 'map') {
		return route.path.replace(/\/@[^/]+\/?$/, '') + query.value;
	}
	if (view.value !== 'grid') {
		return null;
	}
	const pins = markers.value;
	if (!pins.length) {
		return null;
	}
	const center = (key: 'lat' | 'lng') =>
		(pins.reduce((sum, pin) => sum + pin.position[key], 0) / pins.length).toFixed(4);
	const href = `${route.path.replace(/\/+$/, '')}/@${center('lat')},${center('lng')}`;
	return matchPropertySpaRoute(href)?.id === 'map' ? href + query.value : null;
});
const { animating, leaving, applyView } = useViewTransition(pageEl, view);
const hasDetail = computed(() => !!(detail.value || detailPlaceholder.value || leaving.value));
const inDetail = computed(() => view.value === 'detail' || hasDetail.value);
watch(inDetail, (open) => {
	if (!open) {
		detailMap.value = false;
	}
});

const pageClass = computed(() => ({
	'page-property': true,
	'result-list': !hasDetail.value,
	'result-detail': hasDetail.value,
	'view-map': showMap.value,
	'view-grid': !showMap.value,
	'view-animating': animating.value,
	'detail-leaving': leaving.value,
}));

let detailRequest = 0;

function wait(ms: number) {
	return new Promise((resolve) => {
		window.setTimeout(resolve, ms);
	});
}

function detailFromArticle(article: ArticleUiModel): PropertyDetailModel {
	// Card title is "street, city, ST zip"; split it like the full detail until that arrives.
	const comma = article.title.indexOf(', ');
	return {
		title: comma > 0 ? article.title.slice(0, comma) : article.title,
		subtitle: comma > 0 ? article.title.slice(comma + 2) : '',
		tags: article.tags?.length ? { items: article.tags } : null,
		album: article.img
			? {
					images: article.images ?? [article.img],
					initialIndex: 0,
					alt: article.imgAlt || article.title || '',
				}
			: null,
		record: article.attrs?.length ? { heading: 'Facts', items: article.attrs } : null,
	};
}

/** Full detail (all photos, description, open houses, timeline); the card has one photo only. */
async function fetchDetail(prId: string): Promise<PropertyDetailModel | null> {
	try {
		const response = await fetch(`/api/property/detail/${encodeURIComponent(prId)}`);
		const json = response.ok ? await response.json() : null;
		return json?.data?.data?.detail ?? null;
	} catch {
		return null;
	}
}

async function loadDetail(prId: string, animate: boolean) {
	const requestId = ++detailRequest;
	// The card shows at once; the full detail replaces it when it arrives (or is used if first).
	let full: PropertyDetailModel | null = null;
	let applied = false;
	void fetchDetail(prId).then((next) => {
		if (!next || requestId !== detailRequest) {
			return;
		}
		full = next;
		if (applied) {
			store.detail = next;
		}
	});
	const fromGrid = view.value !== 'detail';
	const switching = animate && !fromGrid && store.detail != null;
	const skeletonAt = Date.now();
	if (switching) {
		detailReveal.value = false;
		detailPlaceholder.value = true;
	}
	let article = store.articles.find((item) => item.id === prId);
	if (!article) {
		await store.loadPage(`/api/property/search/${geoPathFromPath(route.path)}`);
		article = store.articles.find((item) => item.id === prId);
	}
	if (requestId !== detailRequest || !article) {
		return;
	}
	const nextDetail = detailFromArticle(article);
	if (switching) {
		await wait(Math.max(0, 1500 - (Date.now() - skeletonAt)));
		if (requestId !== detailRequest) {
			return;
		}
		detailPlaceholder.value = false;
		detailReveal.value = true;
		store.detail = full ?? nextDetail;
		applied = true;
		return;
	}
	detailPlaceholder.value = false;
	store.detail = full ?? nextDetail;
	applied = true;
	if (animate && fromGrid) {
		detailReveal.value = false;
		await nextTick();
		detailReveal.value = true;
		await applyView('detail');
		return;
	}
	detailReveal.value = false;
}

watch(
	() => route.path,
	(path) => {
		const next = viewFromRoute(path);
		const id = listingIdFromPath(path);
		if (next !== 'detail') {
			detailPlaceholder.value = false;
			detailReveal.value = false;
			void applyView(next).then(() => {
				window.setTimeout(() => {
					if (view.value !== 'detail') {
						store.detail = null;
					}
				}, VIEW_FLIP_MS);
			});
			return;
		}
		if (id) {
			void loadDetail(id, true);
		}
	},
);

onMounted(() => {
	const id = listingIdFromPath(route.path);
	if (!id || store.detail) {
		return;
	}
	void loadDetail(id, false);
});

const filterValue = ref<GroupDropdownValue>(groupDropdownValueFromFields(store.filters));
const activeFilter = computed(() => getFilterByDropdown(filterValue.value));
const filtersActive = computed(() => Object.keys(activeFilter.value).length > 0);

watch(filters, (fields) => {
	filterValue.value = groupDropdownValueFromFields(fields);
});

let filterTimer = 0;

function onFilterChange() {
	window.clearTimeout(filterTimer);
	filterTimer = window.setTimeout(() => {
		const query: Record<string, string | string[]> = getQueryByFilter(activeFilter.value);
		['size', 'sort', 'order'].forEach((key) => {
			const kept = route.query[key];
			if (typeof kept === 'string' && kept) {
				query[key] = kept;
			}
		});
		router.replace({ path: route.path, query });
	}, 200);
}

async function loadSearch() {
	const pagePath = route.path.replace(/\/+$/, '') || '/';
	const isIpSearch = pagePath === '/property/search';
	if (!isIpSearch && matchPropertySpaRoute(route.path)?.id !== 'geo') {
		return;
	}
	const geo = isIpSearch ? '' : geoPathFromPath(route.path);
	await store.loadPage(`/api/property/search${geo ? `/${geo}` : ''}${query.value}`);
}

watch(
	() => route.fullPath,
	(fullPath, previous) => {
		if (fullPath === previous || previous === undefined) {
			return;
		}
		void loadSearch();
	},
);

// Below-fold sections load after hydration, and again when navigation changes the geo.
onMounted(() => {
	watch(
		moreUrl,
		(url) => {
			if (url) {
				void store.loadMore(url);
			}
		},
		{ immediate: true },
	);
	// The open listing's sections: again on every listing change (in-app navigation).
	watch(
		detailMoreUrl,
		(url) => {
			if (url) {
				loadDetailMore(url);
			}
		},
		{ immediate: true },
	);
});

// Coming from the states list (/property): the store still holds states, not results.
onMounted(() => {
	if (store.groups.length && !listingIdFromPath(route.path)) {
		void loadSearch();
	}
});
</script>
