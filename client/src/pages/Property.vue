<template>
	<div ref="pageEl" :class="pageStatus">
		<Header :model="header" />
		<Nav v-model="filterValue" :geo="geo" :filters="filters" @change="onFilterChange" />
		<MapView
			v-if="showMap && (markers.length || boundary.length)"
			:model="mapModel"
			@marker-click="openMarkerDetail"
		>
			<!-- Map → list, the same cases as the switch in Result.vue (List side only). -->
			<template #actions>
				<button
					v-if="inDetail && detailMap"
					class="btn"
					type="button"
					aria-label="Close map"
					@click="detailMap = false"
				>
					<i class="icon-close" aria-hidden="true"></i>
				</button>
				<a
					v-else-if="!inDetail && view === 'map' && viewHref"
					class="btn"
					:href="viewHref"
					aria-label="Close map"
				>
					<i class="icon-close" aria-hidden="true"></i>
				</a>
			</template>
		</MapView>
		<Detail
			v-if="hasDetail"
			:key="propertyId"
			:model="detail"
			:close-href="closeHref"
			:geo="detailGeo"
			@section="(section) => loadSection(detailGeoUrls, section)"
		/>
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
			:page-index="pageIndex"
			:page-size="pageSize"
			:total-count="articleTotalCount"
			:href-template="hrefTemplate"
			@toggle-detail-map="detailMap = !detailMap"
			@page="onPage"
		/>
		<Aside
			v-if="!hasDetail"
			:nearby="nearby"
			:geo="asideGeo"
			@section="(section) => loadSection(asideGeoUrls, section)"
		/>
		<PageFooter v-if="footer" :model="footer" />
	</div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { geoSectionUrl, usePropertyStore, type GeoSection, type GeoSectionView } from '../store';
import Detail from '../components/Detail.vue';
import Header from '../components/Header.vue';
import Aside from './Aside.vue';
import Nav from './Nav.vue';
import PageFooter from './PageFooter.vue';
import { useViewTransition, VIEW_FLIP_MS, type PropertyView } from './useViewTransition';
import MapView from '../components/Map.vue';
import type { MapMarker, MapPinTheme, MapUiModel } from '../components/mapModel';
import { shortMoney } from '../../../helpers/market';
import Result from '../components/Result.vue';
import type { ArticleUiModel } from '../components/articleModel';
import type { PropertyDetailModel } from '../components/detailModel';
import {
	groupDropdownValueFromFields,
	type GroupDropdownValue,
} from '../components/groupdropdownModel';
import { getFilterByDropdown, getQueryByFilter } from '../../../helpers/filter.js';
import { getHref } from '../../../helpers/url.js';
import { getZipcodePath, MARKET_GEO_TYPES, SCHOOLS_GEO_TYPES } from '../../../helpers/geo';
import {
	geoPathFromPath,
	listingIdFromPath,
	matchPropertySpaRoute,
	searchCanonicalPath,
	splitStatusFromGeoPath,
} from '../../../helpers/routes/propertySpaRoutes.js';
import { headerMock } from '../components/headerModel';
const store = usePropertyStore();
const route = useRoute();
const router = useRouter();
// The current search (`{geoPath}?{filter}`, list or map): what the list shows and where a listing closes to.
// A listing opened directly (`/property/detail_<id>`) starts from its zip (or city) + status search.
const searchHref = ref(
	listingIdFromPath(route.path)
		? store.geoPath
			? searchCanonicalPath(store.geoPath, store.status)
			: '/property'
		: route.fullPath,
);
// Every search url (pager, filters, map ⇄ list) builds from the current search, never from a listing url.
const search = computed(() => router.resolve(searchHref.value));
const closeHref = computed(() => searchHref.value);
const detail = computed(() => store.detail);
// The header stays put here: the list and map scroll under it.
const header = { ...headerMock, autoHide: false };
const footer = computed(() => store.footer);
const articles = computed(() => store.articles);
const articleTotalCount = computed(() => store.articleTotalCount);
const pageIndex = computed(() => {
	const index = Number(search.value.query.index);
	return Number.isFinite(index) && index > 0 ? index : 1;
});
const pageSize = computed(() => {
	const size = Number(search.value.query.size);
	return Number.isFinite(size) && size > 0 ? size : 50;
});
// `{0}` is the page number. Other query params stay; `index` is filled by the pager.
const hrefTemplate = computed(() => {
	const params = new URLSearchParams();
	for (const [key, value] of Object.entries(search.value.query)) {
		if (key === 'index' || value == null || value === '') {
			continue;
		}
		const values = Array.isArray(value) ? value : [value];
		values.forEach((item) => {
			if (item) {
				params.append(key, item);
			}
		});
	}
	const query = params.toString();
	return `${search.value.path}${query ? `?${query}&` : '?'}index={0}`;
});
const heading = computed(() => store.heading);
const nearby = computed(() => store.nearby);
type GeoUrls = Record<GeoSection, string | null>;
const GEO_SECTIONS: GeoSection[] = ['schools', 'places', 'market', 'forSale', 'sold'];

// Open property id (from its data): keys <Detail> so a new property remounts it with fresh state.
const propertyId = computed(() => detail.value?.metadata?.propertyId ?? '');

// Open listing: its point (geo = address); market from its zipcode. Aside: the search geo path.
const detailGeoUrls = computed<GeoUrls>(() => {
	const point = detail.value?.metadata?.geo;
	const id = propertyId.value;
	const hasPoint = typeof point?.lat === 'number' && typeof point?.lng === 'number';
	const at = hasPoint ? { lat: point.lat as number, lng: point.lng as number } : null;
	const zipPath = point?.zipcode && point?.state ? getZipcodePath(point.zipcode, point.state) : '';
	return {
		schools: at && geoSectionUrl('schools', at),
		places: at && geoSectionUrl('places', at),
		market: zipPath ? geoSectionUrl('market', { path: zipPath }) : null,
		forSale: at && geoSectionUrl('forSale', { ...at, exclude: id }),
		sold: at && geoSectionUrl('sold', { ...at, exclude: id }),
	};
});
// Aside: only the sections the upstream supports for the geo type natively; others are hidden.
const asideGeoUrls = computed<GeoUrls>(() => {
	const path = store.geoPath;
	const type = String(store.geo?.type ?? '');
	return {
		schools: path && SCHOOLS_GEO_TYPES.includes(type) ? geoSectionUrl('schools', { path }) : null,
		places: null,
		market: path && MARKET_GEO_TYPES.includes(type) ? geoSectionUrl('market', { path }) : null,
		forSale: null,
		sold: null,
	};
});

/** Section models for the current urls: loading until its url is fetched. No url → hidden. */
function geoView(urls: GeoUrls) {
	return Object.fromEntries(
		GEO_SECTIONS.map((section) => {
			const entry = store.geoSections[section];
			const url = urls[section];
			const current = !!url && entry.url === url;
			return [
				section,
				{ model: current ? entry.model : null, loading: !!url && !(current && entry.done) },
			];
		}),
	) as GeoSectionView;
}
const detailGeo = computed(() => geoView(detailGeoUrls.value));
const asideGeo = computed(() => geoView(asideGeoUrls.value));

function loadSection(urls: GeoUrls, section: GeoSection) {
	const url = urls[section];
	if (url) {
		void store.loadGeoSection(section, url);
	}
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
// Query part of the current search ("?..." or ""), kept across view links.
const query = computed(() => {
	const at = searchHref.value.indexOf('?');
	return at < 0 ? '' : searchHref.value.slice(at);
});

// Geo boundary: fetched only while the map is shown; the browser caches the response.
const boundary = ref<string[]>([]);
// Map shown: the search map view, or the map swapped in over the list beside a listing.
const showMap = computed(() => view.value === 'map' || detailMap.value);
// client only (after mount)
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

type ListingPin = {
	lat: number;
	lng: number;
	price: number;
	status?: { pinTheme: MapPinTheme; icon?: string; sub?: string; subTheme?: string } | null;
};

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
				theme: pin.status?.pinTheme ?? 'major active',
				icon: pin.status?.icon || undefined,
				sub: pin.status?.sub || undefined,
				subTheme: pin.status?.subTheme,
				article,
			},
		];
	}),
);
// Point-of-interest search (a school): its pin with the listings, so the map fits both.
const poiMarker = computed<MapMarker[]>(() => {
	const poi = store.poi;
	if (!poi) return [];
	return [
		{
			id: 'poi',
			position: { lat: poi.lat, lng: poi.lng },
			title: poi.name,
			icon: 'icon-graduation-cap',
			theme: 'tip active',
			zIndex: 1000,
		},
	];
});
const mapModel = computed<MapUiModel>(() => ({
	className: 'result-map',
	fitMarkers: true,
	gestureHandling: 'greedy',
	disablePoi: true,
	boundaryEncoded: boundary.value,
	markers: [...poiMarker.value, ...markers.value],
}));

// A listing pin or a card in the map panel opens the listing, like its card link.
function openMarkerDetail(marker: MapMarker) {
	if (!marker.article) return; // the school pin only shows its name
	const href = getHref(marker.article);
	if (href && href !== route.path) {
		void router.push(href);
	}
}

// Map ⇄ list on the same geo. The map URL is `/property/<state>/<slug>/@lat,lng` (center of the pins).
const viewHref = computed(() => {
	if (view.value === 'map') {
		return search.value.path.replace(/\/@[^/]+\/?$/, '') + query.value;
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
	const href = `${search.value.path.replace(/\/+$/, '')}/@${center('lat')},${center('lng')}`;
	return matchPropertySpaRoute(href)?.id === 'map' ? href + query.value : null;
});
const { animating, applyView } = useViewTransition(pageEl, view);

// New page (link or button): back to the top of the list. Wide screens scroll `.result` itself.
watch(pageIndex, () => {
	pageEl.value?.querySelector('.result')?.scrollTo({ top: 0 });
	window.scrollTo({ top: 0 });
});
const hasDetail = computed(() => !!detail.value);
const inDetail = computed(() => view.value === 'detail' || hasDetail.value);
watch(inDetail, (open) => {
	if (!open) {
		detailMap.value = false;
	}
});

const pageStatus = computed(() => ({
	'page-property': true,
	'result-list': !hasDetail.value,
	'result-detail': hasDetail.value,
	'view-map': showMap.value,
	'view-grid': !showMap.value,
	'view-animating': animating.value,
}));

let detailRequest = 0;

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
	// The list stays as it is: a listing not in it waits for its full detail.
	const article = store.articles.find((item) => item.id === prId);
	const shown = full ?? (article ? detailFromArticle(article) : await fetchDetail(prId));
	if (requestId !== detailRequest || !shown) {
		return;
	}
	// Card data (or the full detail, if it came first) renders directly: no placeholder.
	store.detail = full ?? shown;
	applied = true;
	if (animate && view.value !== 'detail') {
		await applyView('detail');
	}
}

watch(
	() => route.path,
	(path) => {
		const next = viewFromRoute(path);
		const id = listingIdFromPath(path);
		if (next !== 'detail') {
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

function onPage(index: number) {
	const query = { ...search.value.query };
	if (index <= 1) {
		delete query.index;
	} else {
		query.index = String(index);
	}
	void router.push({ path: search.value.path, query });
}

function onFilterChange() {
	window.clearTimeout(filterTimer);
	filterTimer = window.setTimeout(() => {
		const query: Record<string, string | string[]> = getQueryByFilter(activeFilter.value);
		['size', 'sort', 'order'].forEach((key) => {
			const kept = search.value.query[key];
			if (typeof kept === 'string' && kept) {
				query[key] = kept;
			}
		});
		// Status lives in the path (`/sold`, `/rentals`), not the query.
		const status = [query['propertyStatus[]']].flat()[0] || '';
		delete query['propertyStatus[]'];
		const { geoPath } = splitStatusFromGeoPath(search.value.path.replace(/^\/property\/?/, ''));
		const coords = geoPath.match(/\/@[^/]+$/)?.[0] || '';
		const path =
			searchCanonicalPath(geoPath.slice(0, geoPath.length - coords.length), status) + coords;
		// On a listing url, push: the listing stays in history.
		const go = listingIdFromPath(route.path) ? router.push : router.replace;
		void go({ path, query });
	}, 200);
}

async function loadSearch() {
	const pagePath = route.path.replace(/\/+$/, '') || '/';
	const isIpSearch = pagePath === '/property/search';
	if (!isIpSearch && matchPropertySpaRoute(route.path)?.id !== 'geo') {
		return;
	}
	searchHref.value = route.fullPath;
	const geo = isIpSearch ? '' : geoPathFromPath(route.path);
	await store.loadPage(`/api/property/search${geo ? `/${geo}` : ''}${query.value}`);
}

// A listing url never reloads the list; closing back to the current search does not either.
watch(
	() => route.fullPath,
	(fullPath, previous) => {
		if (fullPath === previous || previous === undefined) {
			return;
		}
		if (listingIdFromPath(route.path) || fullPath === searchHref.value) {
			return;
		}
		void loadSearch();
	},
);

// Coming from the states list (/property): the store still holds states, not results.
onMounted(() => {
	if (listingIdFromPath(route.path)) {
		return;
	}
	// A search page rendered before the total was on the page state still has the cards.
	if (store.groups.length || (store.articles.length > 0 && !store.articleTotalCount)) {
		void loadSearch();
	}
});
</script>
