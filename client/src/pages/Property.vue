<template>
	<div ref="pageEl" :class="pageClass">
		<Header :model="header" />
		<nav class="listing-nav" aria-label="Listing">
			<div v-if="breadcrumbLinks.length" class="breadcrumb">
				<ul>
					<li v-for="(link, index) in breadcrumbLinks" :key="index">
						<span v-if="!link.href">{{ link.text }}</span>
						<a v-else :href="link.href">{{ link.text }}</a>
					</li>
				</ul>
			</div>
			<div v-if="filters.length" class="filter">
				<Filter
					v-model="filterValue"
					:data="filters"
					@change="onFilterChange"
					@input="onFilterChange"
				/>
			</div>
			<a v-if="viewHref" class="btn" :href="viewHref">
				{{ view === 'map' ? 'List' : 'Map' }}
			</a>
		</nav>
		<MapView
			v-if="view === 'map' && (mapModel.markers.length || boundary.length)"
			:model="mapModel"
		/>
		<Detail
			v-if="detail || detailPlaceholder || leaving"
			:model="detail"
			:placeholder="detailPlaceholder"
			:reveal="detailReveal"
		>
			<div v-if="detailMoreUrl" class="section more detail-more" :class="moreState.detail">
				<div class="skeleton"></div>
				<section v-if="more.detail?.schools" class="grid grid-xs-1">
					<h2 class="f4 text-bold">Schools that serve this home</h2>
					<List :model="more.detail.schools" />
				</section>
				<section v-if="more.detail?.places" class="grid grid-xs-1">
					<h2 class="f4 text-bold">Nearby places</h2>
					<div v-tab="0" class="flex wrap">
						<button
							v-for="(place, index) in more.detail.places"
							:key="place.title"
							type="button"
							class="tab default"
							:data-target="`place-${index}`"
						>
							{{ place.title }}
						</button>
					</div>
					<List
						v-for="(place, index) in more.detail.places"
						:key="place.title"
						:data-id="`place-${index}`"
						:model="place.list"
					/>
				</section>
				<Market v-if="more.detail?.market" :model="more.detail.market" />
				<section v-if="more.detail?.forSale" class="grid grid-xs-1">
					<h2 class="f4 text-bold">Nearby homes for sale</h2>
					<ul class="flex scroll-x">
						<li v-for="item in more.detail.forSale" :key="item.id">
							<Article :model="item" />
						</li>
					</ul>
				</section>
				<section v-if="more.detail?.sold" class="grid grid-xs-1">
					<h2 class="f4 text-bold">Recently sold nearby</h2>
					<ul class="flex scroll-x">
						<li v-for="item in more.detail.sold" :key="item.id">
							<Article :model="item" />
						</li>
					</ul>
				</section>
				<p class="more-empty">No nearby information for this home yet.</p>
				<p class="more-error">
					Nearby information could not load.
					<button type="button" class="btn" @click="loadDetailMore(detailMoreUrl)">
						Try again
					</button>
				</p>
			</div>
		</Detail>
		<!-- One h1 per page: the open listing's title wins, so the heading steps down to text. -->
		<component :is="detail ? 'p' : 'h1'" v-if="heading" class="result-title f4 text-bold">
			{{ heading }}
		</component>
		<Sitemap v-if="showStates" title="Browse by state" :groups="groups" />
		<Result v-else :articles="articles" :show-reset="filtersActive" />
		<div v-if="market || nearby.length || moreUrl" class="geo-info fixed">
			<Market v-if="market" :model="market" />
			<LinkGroups :groups="nearby" />
			<section v-if="moreUrl" class="section more schools" :class="moreState.search">
				<h2 class="f4 text-bold">Top-rated public schools</h2>
				<div class="skeleton"></div>
				<List v-if="more.search?.schools" :model="more.search.schools" />
				<p class="more-empty">No school ratings for this area yet.</p>
				<p class="more-error">
					Schools could not load.
					<button type="button" class="btn" @click="moreUrl && store.loadMore(moreUrl)">
						Try again
					</button>
				</p>
			</section>
		</div>
		<PageFooter v-if="footer" :model="footer" />
	</div>
</template>

<script setup lang="ts">
import { computed, nextTick, onMounted, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { usePropertyStore } from '../store';
import Detail from '../components/Detail.vue';
import Filter from '../components/Filter.vue';
import Header from '../components/Header.vue';
import PageFooter from './PageFooter.vue';
import LinkGroups from './LinkGroups.vue';
import List from '../components/List.vue';
import Article from '../components/Article.vue';
import tab from '../directives/tab';
import Market from './Market.vue';
import MapView from '../components/Map.vue';
import type { MapMarker, MapUiModel } from '../components/mapModel';
import { shortMoney } from '../../../helpers/market';
import Result from '../components/Result.vue';
import Sitemap from '../components/Sitemap.vue';
import type { ArticleUiModel } from '../components/articleModel';
import type { PropertyDetailModel } from '../components/detailModel';
import type { GroupDropdownField, GroupDropdownValue } from '../components/groupdropdownModel';
import { getQueryStringByFilter } from '../../../helpers/filter.js';
import {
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
const groups = computed(() => store.groups);
const heading = computed(() => store.heading);
const market = computed(() => store.market);
const nearby = computed(() => store.nearby);
const moreUrl = computed(() => store.moreUrl);
const more = computed(() => store.more);
const moreState = computed(() => store.moreState);
const vTab = tab;
const detailMoreUrl = computed(() => {
	const id = listingIdFromPath(route.path);
	return id ? `/api/property/detail/${encodeURIComponent(id)}/more` : null;
});

function loadDetailMore(url: string) {
	void store.loadMore(url, 'detail');
}
const showStates = computed(
	() => !articles.value.length && !detail.value && groups.value.length > 0,
);
const filters = computed(() => store.filters);
const breadcrumbLinks = computed(() => store.breadcrumb?.links ?? []);

type PropertyView = 'grid' | 'detail' | 'map';

const viewFlipMs = 500;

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

// Geo boundary: fetched only while the map is shown; the browser caches the response.
const boundary = ref<string[]>([]);
// client only (after mount), like the other "more" data
onMounted(() =>
	watch(
		() => (view.value === 'map' ? store.boundaryKey : null),
		async (key) => {
			if (!key) {
				boundary.value = [];
				return;
			}
			const rings = await fetch(`/api/geo-boundary/${key}`)
				.then((res) => (res.ok ? res.json() : []))
				.catch(() => []);
			// ignore a late answer for a geo the user has already left
			if (key === store.boundaryKey && view.value === 'map') {
				boundary.value = Array.isArray(rings) ? rings : [];
			}
		},
		{ immediate: true },
	),
);

type ListingPin = { lat: number; lng: number; price: number };

// Search map (DS-18): one pin per listing with a position; the pin card is the listing card.
const mapModel = computed<MapUiModel>(() => ({
	className: 'result-map',
	fitMarkers: true,
	gestureHandling: 'greedy',
	boundaryEncoded: boundary.value,
	markers: articles.value.flatMap((item): MapMarker[] => {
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
}));

// Map ⇄ list on the same geo. The map URL is `/property/<state>/<slug>/@lat,lng` (center of the pins).
const viewHref = computed(() => {
	const query = route.fullPath.includes('?')
		? route.fullPath.slice(route.fullPath.indexOf('?'))
		: '';
	if (view.value === 'map') {
		return route.path.replace(/\/@[^/]+\/?$/, '') + query;
	}
	if (view.value !== 'grid') {
		return null;
	}
	const pins = mapModel.value.markers;
	if (!pins.length) {
		return null;
	}
	const center = (key: 'lat' | 'lng') =>
		(pins.reduce((sum, pin) => sum + pin.position[key], 0) / pins.length).toFixed(4);
	const href = `${route.path.replace(/\/+$/, '')}/@${center('lat')},${center('lng')}`;
	return matchPropertySpaRoute(href)?.id === 'map' ? href + query : null;
});
const animating = ref(false);
const leaving = ref(false);

const pageClass = computed(() => ({
	'page-property': true,
	[`view-${view.value}`]: true,
	'view-animating': animating.value,
	'detail-leaving': leaving.value,
}));

type ItemRect = {
	item: HTMLElement;
	top: number;
	left: number;
	width: number;
	height: number;
};

let flipToken = 0;
let flyToken = 0;
let pendingFlip: { target: PropertyView; from: ItemRect[]; token: number } | null = null;

function resultItems() {
	const root = pageEl.value;
	if (!root) {
		return [];
	}
	return Array.from(root.querySelectorAll<HTMLElement>('section.result li.item'));
}

function measureItems(items: HTMLElement[]) {
	return items
		.map((item) => {
			const rect = item.getBoundingClientRect();
			return {
				item,
				top: rect.top,
				left: rect.left,
				width: rect.width,
				height: rect.height,
			};
		})
		.filter((entry) => entry.width > 0 && entry.height > 0);
}

function clearItemTransforms(items: HTMLElement[]) {
	items.forEach((item) => {
		item.style.transition = '';
		item.style.transform = '';
	});
}

function endFlip(token: number, items: HTMLElement[]) {
	if (token !== flipToken) {
		return;
	}
	flipToken += 1;
	clearItemTransforms(items);
	animating.value = false;
}

function beginFlip(target: PropertyView) {
	flipToken += 1;
	const token = flipToken;
	const from = view.value === 'grid' || view.value === 'detail' ? measureItems(resultItems()) : [];
	clearItemTransforms(from.map((entry) => entry.item));
	if (!from.length) {
		pendingFlip = null;
		animating.value = false;
		return;
	}
	animating.value = true;
	pendingFlip = { target, from, token };
}

function playFlip(target: PropertyView) {
	const pending = pendingFlip;
	pendingFlip = null;
	if (!pending || pending.target !== target || pending.token !== flipToken) {
		return;
	}
	const { from, token } = pending;
	const moves: HTMLElement[] = [];
	from.forEach((prev) => {
		const next = prev.item.getBoundingClientRect();
		const dx = prev.left - next.left;
		const dy = prev.top - next.top;
		if (dx === 0 && dy === 0) {
			return;
		}
		prev.item.style.transition = 'none';
		prev.item.style.transform = `translate(${dx}px, ${dy}px)`;
		moves.push(prev.item);
	});
	if (!moves.length) {
		endFlip(
			token,
			from.map((entry) => entry.item),
		);
		return;
	}
	requestAnimationFrame(() => {
		if (token !== flipToken) {
			return;
		}
		moves.forEach((item) => {
			item.style.transition = '';
			item.style.transform = '';
		});
		let remaining = moves.length;
		let settled = false;
		const finish = () => {
			if (settled) {
				return;
			}
			settled = true;
			moves.forEach((item) => {
				item.removeEventListener('transitionend', onEnd);
			});
			endFlip(
				token,
				from.map((entry) => entry.item),
			);
		};
		const onEnd = (event: TransitionEvent) => {
			if (event.propertyName !== 'transform') {
				return;
			}
			remaining -= 1;
			if (remaining <= 0) {
				finish();
			}
		};
		moves.forEach((item) => {
			item.addEventListener('transitionend', onEnd);
		});
		setTimeout(finish, viewFlipMs + 80);
	});
}

function detailBody() {
	return pageEl.value?.querySelector<HTMLElement>('.detail-body') ?? null;
}

function pinDetailBody(transform: string) {
	const body = detailBody();
	if (!body) {
		return;
	}
	body.style.transition = 'none';
	body.style.transform = transform;
}

function releaseDetailBody() {
	const body = detailBody();
	if (!body) {
		return;
	}
	body.style.transition = '';
	body.style.transform = '';
}

function beginFly(target: 'detail' | 'grid') {
	flyToken += 1;
	const from = view.value;
	if ((from !== 'grid' && from !== 'detail') || !detailBody()) {
		leaving.value = false;
		return;
	}
	if (target === 'grid' && from === 'detail') {
		leaving.value = true;
		pinDetailBody('translateX(0)');
		return;
	}
	if (target === 'detail' && from === 'grid') {
		leaving.value = false;
		pinDetailBody('translateX(100%)');
	}
}

function playFly(target: 'detail' | 'grid') {
	const token = flyToken;
	const body = detailBody();
	if (!body || !body.style.transform) {
		return;
	}
	requestAnimationFrame(() => {
		if (token !== flyToken) {
			return;
		}
		releaseDetailBody();
		if (target !== 'grid') {
			return;
		}
		let settled = false;
		const finish = () => {
			if (settled || token !== flyToken) {
				return;
			}
			settled = true;
			body.removeEventListener('transitionend', onEnd);
			leaving.value = false;
		};
		const onEnd = (event: TransitionEvent) => {
			if (event.propertyName !== 'transform') {
				return;
			}
			finish();
		};
		body.addEventListener('transitionend', onEnd);
		setTimeout(finish, viewFlipMs + 80);
	});
}

async function applyView(next: PropertyView) {
	const prev = view.value;
	if (prev === next) {
		return;
	}
	const pair = (prev === 'grid' && next === 'detail') || (prev === 'detail' && next === 'grid');
	if (pair && (next === 'grid' || next === 'detail')) {
		beginFlip(next);
		beginFly(next);
		view.value = next;
		await nextTick();
		playFlip(next);
		playFly(next);
		return;
	}
	leaving.value = false;
	animating.value = false;
	view.value = next;
}

let detailRequest = 0;

function wait(ms: number) {
	return new Promise((resolve) => {
		window.setTimeout(resolve, ms);
	});
}

function detailFromArticle(article: ArticleUiModel): PropertyDetailModel {
	return {
		title: article.title,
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
		const geo = route.path.replace(/^\/property\//, '').replace(/\/detail_[^/]+\/?$/, '');
		await store.loadPage(`/api/property/search/${geo}`);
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
				}, viewFlipMs);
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

function modelFromFields(fields: GroupDropdownField[]): GroupDropdownValue {
	const value: GroupDropdownValue = {};
	fields.forEach((field) => {
		if (field.type === 'range') {
			value[field.id] = ['', ''];
			return;
		}
		if (field.type === 'single') {
			value[field.id] = field.options.find((option) => option.checked)?.value ?? '';
			return;
		}
		value[field.id] = field.options
			.filter((option) => option.checked)
			.map((option) => option.value);
	});
	return value;
}

const filterValue = ref<GroupDropdownValue>(modelFromFields(store.filters));
const filtersActive = computed(() => Object.keys(filterFromDropdown(filterValue.value)).length > 0);

watch(filters, (fields) => {
	filterValue.value = modelFromFields(fields);
});

function numberOrEmpty(value: string | undefined) {
	if (value == null || value === '') {
		return undefined;
	}
	const number = Number(value);
	return Number.isFinite(number) ? number : undefined;
}

function pair(value: GroupDropdownValue[string]) {
	return Array.isArray(value) ? value : ['', ''];
}

function filterFromDropdown(value: GroupDropdownValue) {
	const filter: Record<string, unknown> = {};
	const ranges: { id: string; min: string; max: string }[] = [
		{ id: 'price', min: 'minPrice', max: 'maxPrice' },
		{ id: 'bed', min: 'minBed', max: 'maxBed' },
		{ id: 'bath', min: 'minBath', max: 'maxBath' },
	];
	ranges.forEach((field) => {
		const [minText, maxText] = pair(value[field.id]);
		const min = numberOrEmpty(minText);
		const max = numberOrEmpty(maxText);
		if (min !== undefined) {
			filter[field.min] = min;
		}
		if (max !== undefined) {
			filter[field.max] = max;
		}
	});
	const types = value.propertyType;
	if (Array.isArray(types) && types.length) {
		filter.propertyTypes = types.map((item) => item.toUpperCase());
	}
	const status = value.propertyStatus;
	if (status === 'sold') {
		filter.searchPropertyStatus = 'INACTIVE';
	} else if (status === 'rental') {
		filter.searchPropertyStatus = 'FOR_RENT';
	}
	const tags = Array.isArray(value.tags) ? value.tags : [];
	if (tags.includes('photo')) {
		filter.hasPhoto = true;
	}
	if (status !== 'sold' && status !== 'rental') {
		if (tags.includes('construction')) {
			filter.isNewConstruction = true;
		}
		if (tags.includes('openhouse')) {
			filter.isOpenHousesOnly = true;
		}
	}
	return filter;
}

let filterTimer = 0;

function onFilterChange() {
	window.clearTimeout(filterTimer);
	filterTimer = window.setTimeout(() => {
		const current = new URLSearchParams(window.location.search);
		const next = new URLSearchParams(getQueryStringByFilter(filterFromDropdown(filterValue.value)));
		['size', 'sort', 'order'].forEach((key) => {
			const kept = current.get(key);
			if (kept) {
				next.set(key, kept);
			}
		});
		const query: Record<string, string | string[]> = {};
		new Set(next.keys()).forEach((key) => {
			const all = next.getAll(key);
			query[key] = all.length > 1 ? all : all[0];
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
	const geo = isIpSearch
		? ''
		: route.path.replace(/^\/property\//, '').replace(/\/detail_[^/]+\/?$/, '');
	const search = route.fullPath.includes('?')
		? route.fullPath.slice(route.fullPath.indexOf('?'))
		: '';
	await store.loadPage(`/api/property/search${geo ? `/${geo}` : ''}${search}`);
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
