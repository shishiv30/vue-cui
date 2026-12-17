<template>
	<div ref="pageEl" :class="pageStatus">
		<Header :model="header" />
		<Nav
			v-model="filterValue"
			:geo="geo"
			:filters="filters"
			:filter-tip="filterTip"
			@change="onFilterChange"
		/>
		<MapView
			ref="mapView"
			v-if="!chatOpen && showMap && (markers.length || boundary.length || mapCoords)"
			:model="mapModel"
			@marker-click="openMarkerDetail"
			@zoomed="onZoomed"
			@moved="onMoved"
			@boundary-box="boundaryBox = $event"
			@select="pickedId = $event"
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
			<template #actions-start>
				<button
					v-if="boundaryBox"
					v-tooltip.bottom.manual="boundaryTip"
					class="btn small boundary-toggle"
					type="button"
					:aria-label="boundaryLocked ? 'Unlock boundary' : 'Lock boundary'"
					:aria-pressed="boundaryEnabled"
					@click="onBoundaryToggle"
				>
					<i :class="boundaryLocked ? 'icon-lock' : 'icon-unlock'" aria-hidden="true"></i>
				</button>
			</template>
		</MapView>
		<section v-if="chatOpen" class="result-chat">
			<button
				class="btn result-chat-close"
				type="button"
				aria-label="Close chat"
				@click="closeChat"
			>
				<i class="icon-close" aria-hidden="true"></i>
			</button>
			<GeoCanvas :show-results="false" autofocus @node-click="onChatNode" />
		</section>
		<Detail
			v-if="hasDetail"
			:key="propertyId"
			:model="detail"
			:close-href="closeHref"
			:geo="detailGeo"
			@section="(section) => loadSection(detailGeoUrls, section)"
		>
			<template #actions>
				<PropertySwitch
					:view="chatOpen ? 'chat' : detailMap ? 'map' : 'grid'"
					:has-map="markers.length > 0"
					@map="
						detailMap = true;
						chatOpen = false;
					"
					@chat="chatOpen = true"
				/>
			</template>
		</Detail>
		<Result
			:articles="articles"
			:show-reset="filtersActive"
			:heading="heading"
			:as-heading="!detail"
			:in-detail="inDetail"
			:view-href="viewHref"
			:view="view"
			:show-list="!detailMap"
			:page-index="pageIndex"
			:page-size="pageSize"
			:total-count="articleTotalCount"
			:href-template="hrefTemplate"
			:sort-options="sortOptions"
			:chat="chatOpen"
			@chat="chatOpen = true"
			@view-switch="chatOpen = false"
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
import debounce from 'lodash/debounce.js';
import { useRoute, useRouter } from 'vue-router';
import { geoSectionUrl, usePropertyStore, type GeoSection, type GeoSectionView } from '../store';
import Detail from '../components/Detail.vue';
import Header from '../components/Header.vue';
import Aside from './Aside.vue';
import Nav from './Nav.vue';
import PageFooter from './PageFooter.vue';
import { useViewTransition, VIEW_FLIP_MS, type PropertyView } from './useViewTransition';
import MapView from '../components/Map.vue';
import GeoCanvas from '../components/GeoCanvas.vue';
import type { GeoNodeClickEvent } from '../components/geoCanvasModel';
import {
	pointInBounds,
	type MapBoundaryBox,
	type MapLatLng,
	type MapMarker,
	type MapMoved,
	type MapPinTheme,
	type MapUiModel,
} from '../components/mapModel';
import { shortMoney } from '../../../helpers/market';
import Result from '../components/Result.vue';
import PropertySwitch from '../components/PropertySwitch.vue';
import type { ArticleUiModel } from '../components/articleModel';
import type { PropertyDetailModel } from '../components/detailModel';
import {
	groupDropdownValueFromFields,
	type GroupDropdownValue,
} from '../components/groupdropdownModel';
import { getFilterByDropdown, getQueryByFilter } from '../../../helpers/filter.js';
import { getHref, mapCoordsQuery, parseMapCoords } from '../../../helpers/url.js';
import { getZipcodePath, MARKET_GEO_TYPES, SCHOOLS_GEO_TYPES } from '../../../helpers/geo';
import { mapSchoolToArticle } from '../../../helpers/article';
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
		// No POI upstream: the places section stays hidden.
		places: null,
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

// Map viewport in the url (`ne` / `sw` / `zoom` query): the map view is the one with a viewport.
const mapCoords = computed(() => parseMapCoords(route.query));

function viewFromRoute(path: string): PropertyView {
	if (listingIdFromPath(path)) {
		return 'detail';
	}
	return mapCoords.value ? 'map' : 'grid';
}

const pageEl = ref<HTMLElement | null>(null);
const view = ref<PropertyView>(viewFromRoute(route.path));
// A school search opens on the map: its school pin and boundary are map content.
watch(
	() => store.poi,
	(poi) => {
		if (poi && view.value === 'grid') view.value = 'map';
	},
	{ immediate: true },
);

const detailMap = ref(false);
// Chat panel (GeoCanvas) over the current view; closing it shows that view again. Not in the url.
const chatOpen = ref(false);
// Close the chat: back to the view under it; with no prev view (opened direct on the map), the grid.
function closeChat() {
	chatOpen.value = false;
	if (view.value === 'map' && !window.history.state?.back && viewHref.value) {
		void router.push(viewHref.value);
	}
}
// Chat link or POI: run that search; the chat stays open. Geo / school clicks stay in the canvas panel.
function onChatNode(event: GeoNodeClickEvent) {
	if ((event.type === 'link' || event.type === 'poi') && event.href) {
		void router.push(event.href);
	}
}
// Query part of the current search ("?..." or ""), kept across view links.
const query = computed(() => {
	const at = searchHref.value.indexOf('?');
	return at < 0 ? '' : searchHref.value.slice(at);
});

// Geo boundary: fetched only while the map is shown; the browser caches the response.
const boundary = ref<string[]>([]);
// Boundary key of the shown boundary, and the new-search key the map fits on.
const shownKey = ref<string | null>(null);
const fitKey = ref('');
// Boundary box (from the map), and the toggle state. Unlocked: `enabled` follows the map center.
const boundaryBox = ref<MapBoundaryBox | null>(null);
const boundaryLocked = ref(false);
const boundaryEnabled = ref(true);
// Map shown: the search map view, or the map swapped in over the list beside a listing.
const showMap = computed(() => view.value === 'map' || detailMap.value);
// client only (after mount)
onMounted(() =>
	watch(
		() => (showMap.value ? store.boundaryKey : null),
		async (key) => {
			// Disabled boundary: the url has no geo, keep the boundary for the toggle.
			if (!key && !boundaryEnabled.value && shownKey.value) {
				return;
			}
			if (key === shownKey.value) {
				return;
			}
			// a new search: drop the old boundary, fetch the new one (missing stays empty)
			shownKey.value = key;
			boundary.value = [];
			boundaryLocked.value = false;
			boundaryEnabled.value = true;
			fitKey.value = `${key ?? ''}|${store.poi?.name ?? ''}`;
			if (!key) {
				return;
			}
			const rings = await fetch(`/api/geo-boundary/${key}`)
				.then((res) => (res.ok ? res.json() : []))
				.catch(() => []);
			// ignore a late answer for a geo the user has already left
			if (key === shownKey.value && showMap.value) {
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
				label: pin.price > 0 ? shortMoney(pin.price) : 'N/A',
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
/** The pin the user picked, or null when closed. Undefined: the default (school pin, or listing detail). */
const pickedId = ref<string | null | undefined>(undefined);
// a different school starts again with its default card (a refetch of the same one does not)
watch(
	() => (store.poi ? `${store.poi.name}|${store.poi.lat}|${store.poi.lng}` : ''),
	() => {
		pickedId.value = undefined;
	},
);
const poiMarker = computed<MapMarker[]>(() => {
	const poi = store.poi;
	if (!poi) return [];
	return [
		{
			id: 'poi',
			position: { lat: poi.lat, lng: poi.lng },
			title: poi.name,
			icon: poi.type === 'poi' ? 'icon-map-marker' : 'icon-mortar-board',
			theme: 'major active',
			poi: true,
			// a school: its article as a float card (rating circle in place of the photo); a POI
			// (workplace) pin only shows its name
			article:
				poi.type === 'poi'
					? undefined
					: mapSchoolToArticle({
							name: poi.name,
							level: poi.level,
							mode: poi.type,
							district_name: poi.districtName,
							rating: poi.rating,
						}),
		},
	];
});
// `result-detail view-map`: the open listing is a home POI pin, with its card open.
const homeMarker = computed<MapMarker | null>(() => {
	const id = listingIdFromPath(route.path);
	if (!id || !hasDetail.value || !showMap.value) return null;
	const listed = markers.value.find((marker) => marker.id === id);
	const geo = detail.value?.metadata?.geo;
	const position =
		listed?.position ??
		(typeof geo?.lat === 'number' && typeof geo?.lng === 'number'
			? { lat: geo.lat as number, lng: geo.lng as number }
			: null);
	if (!position) return null;
	return {
		id,
		position,
		title: detail.value?.title || listed?.title,
		desc: detail.value?.subtitle,
		icon: 'icon-home',
		theme: 'major active',
		poi: true,
	};
});
// Start view from the url, taken when the map opens (later pans only write the url, never move the map).
const startView = ref(mapCoords.value);
watch(showMap, (open) => {
	if (open) {
		startView.value = mapCoords.value;
	}
});
const mapModel = computed<MapUiModel>(() => ({
	className: 'result-map',
	// the card closes and opens by the user; until then a school search opens its pin, a listing detail wins
	selectedId:
		pickedId.value !== undefined
			? (pickedId.value ?? undefined)
			: (homeMarker.value?.id ?? poiMarker.value[0]?.id),
	// a url viewport wins over fitting the boundary or the pins
	fitMarkers: !startView.value,
	fitKey: fitKey.value,
	...(startView.value && {
		center: {
			lat: (startView.value.ne.lat + startView.value.sw.lat) / 2,
			lng: (startView.value.ne.lng + startView.value.sw.lng) / 2,
		},
		zoom: startView.value.zoom,
	}),
	gestureHandling: 'greedy',
	disablePoi: true,
	boundaryEncoded: boundary.value,
	boundaryMuted: !boundaryEnabled.value,
	boundaryAuto: !boundaryLocked.value,
	markers: [
		...poiMarker.value,
		...(homeMarker.value ? [homeMarker.value] : []),
		...markers.value.filter((marker) => marker.id !== homeMarker.value?.id),
	],
}));

// A listing pin or a card in the map panel opens the listing, like its card link.
function openMarkerDetail(marker: MapMarker) {
	if (!marker.article) return; // the school pin only shows its name
	const href = getHref(marker.article);
	if (href && href !== route.path) {
		void router.push(href);
	}
}

// Search url with the current query, minus `index` and the map viewport, plus `extra` ('' drops a key).
function searchUrl(extra: Record<string, string> = {}) {
	const params = new URLSearchParams();
	for (const [key, value] of Object.entries(search.value.query)) {
		if (['index', 'ne', 'sw', 'zoom'].includes(key)) continue;
		[value].flat().forEach((item) => item && params.append(key, item));
	}
	Object.entries(extra).forEach(([key, value]) =>
		value ? params.set(key, value) : params.delete(key),
	);
	const text = params.toString().replace(/%2C/g, ',');
	return `${search.value.path}${text ? `?${text}` : ''}`;
}

// Sort links in the result title (`?sort=&order=`, see helpers/filter.ts SORT_COLUMNS).
const SORTS = [
	{ text: 'Recommended', sort: '', order: '' },
	{ text: 'Newest', sort: 'new', order: 'desc' },
	{ text: 'Price: high to low', sort: 'price', order: 'desc' },
	{ text: 'Price: low to high', sort: 'price', order: 'asc' },
	{ text: 'Square feet', sort: 'sqft', order: 'desc' },
	{ text: 'Price / sqft', sort: 'ppsf', order: 'asc' },
	{ text: 'Lot size', sort: 'lot', order: 'desc' },
	{ text: 'Beds', sort: 'beds', order: 'desc' },
	{ text: 'Baths', sort: 'baths', order: 'desc' },
	{ text: 'Recently updated', sort: 'updated', order: 'desc' },
];
const sortOptions = computed(() => {
	if (inDetail.value) {
		return [];
	}
	const { sort = '', order = '', ne = '', sw = '', zoom = '' } = search.value.query;
	// The map view stays open: keep its viewport.
	const viewport = { ne, sw, zoom } as Record<string, string>;
	const current = sort ? `${sort}-${order === 'asc' ? 'asc' : 'desc'}` : '';
	return SORTS.map((item) => ({
		text: item.text,
		href: searchUrl({ ...viewport, sort: item.sort, order: item.order }),
		active: (item.sort ? `${item.sort}-${item.order}` : '') === current,
	}));
});

// Map ⇄ list on the same geo. The map url adds `ne` / `sw` / `zoom` (the pins' box) to the list url.
const viewHref = computed(() => {
	if (view.value === 'map') {
		return searchUrl();
	}
	if (view.value !== 'grid') {
		return null;
	}
	const pins = markers.value;
	if (!pins.length) {
		return null;
	}
	const lats = pins.map((pin) => pin.position.lat);
	const lngs = pins.map((pin) => pin.position.lng);
	const padLat = (Math.max(...lats) - Math.min(...lats)) * 0.1 || 0.01;
	const padLng = (Math.max(...lngs) - Math.min(...lngs)) * 0.1 || 0.01;
	const ne = { lat: Math.max(...lats) + padLat, lng: Math.max(...lngs) + padLng };
	const sw = { lat: Math.min(...lats) - padLat, lng: Math.min(...lngs) - padLng };
	// ~800px wide map: 256px = 360° at zoom 0
	const zoom = Math.min(16, Math.max(4, Math.round(Math.log2(1125 / (ne.lng - sw.lng)))));
	return searchUrl(mapCoordsQuery({ ne, sw }, zoom));
});

// Current map viewport (url first, then the user's moves) and its center.
const SEARCH_PATH = '/property/search';
const current = { coords: mapCoords.value, center: null as MapLatLng | null };
if (current.coords) {
	current.center = {
		lat: (current.coords.ne.lat + current.coords.sw.lat) / 2,
		lng: (current.coords.ne.lng + current.coords.sw.lng) / 2,
	};
}
// Last geo path: restored when the boundary is enabled again.
let lastGeoPath = '';
watch(
	() => route.path,
	(path) => {
		if (path !== SEARCH_PATH && !listingIdFromPath(path)) lastGeoPath = path;
	},
	{ immediate: true },
);

// Map pan / zoom / toggle → url (the list refetches from it). Enabled: geo path + query; disabled: search path.
const writeViewport = debounce(() => {
	const coords = current.coords;
	if (!coords || view.value !== 'map' || listingIdFromPath(route.path)) {
		return;
	}
	const next = mapCoordsQuery(coords, coords.zoom);
	const path = boundaryEnabled.value ? lastGeoPath || route.path : SEARCH_PATH;
	const same = path === route.path;
	if (
		same &&
		route.query.ne === next.ne &&
		route.query.sw === next.sw &&
		route.query.zoom === next.zoom
	) {
		return;
	}
	const query = boundaryEnabled.value ? { ...route.query, ...next } : next;
	delete query.index;
	void router.replace({ path, query });
}, 400);

// Unlocked: enabled while the map center is inside the boundary box.
const mapView = ref<{ getCenter: () => MapLatLng | null } | null>(null);
function checkBoundary() {
	current.center = mapView.value?.getCenter() ?? current.center;
	if (!boundaryLocked.value && boundaryBox.value && current.center) {
		boundaryEnabled.value = pointInBounds(current.center, boundaryBox.value);
	}
}
watch(boundaryBox, checkBoundary);

function closePickedCard() {
	// The school card pops only on the first load; once the user moves the map it stays closed.
	if (pickedId.value === undefined) {
		pickedId.value = null;
	}
}
// Map emits `zoomed` then `moved` (with the new bounds), so only the level is kept here.
let zoomLevel = mapCoords.value?.zoom ?? 12;
function onZoomed(zoom: number) {
	zoomLevel = zoom;
}
function onMoved({ center, ne, sw }: MapMoved) {
	closePickedCard();
	current.coords = { ne, sw, zoom: zoomLevel };
	current.center = center;
	checkBoundary();
	writeViewport();
}
// locked → unlocked (recheck now); unlocked → locked + disabled.
function onBoundaryToggle() {
	if (boundaryLocked.value) {
		boundaryLocked.value = false;
		checkBoundary();
	} else {
		boundaryLocked.value = true;
		boundaryEnabled.value = false;
	}
	writeViewport();
	void writeViewport.flush();
}
const boundaryTip = computed(() =>
	boundaryEnabled.value && !articles.value.length && !filtersActive.value
		? 'Disable boundary to show results in current map'
		: '',
);
// No results with filters on: the tip points at the filter; a click on it resets them all.
const filterTip = computed(() =>
	filtersActive.value && !articles.value.length ? 'No results. Click to reset all filters' : '',
);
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
	'view-chat': chatOpen.value,
	'view-map': !chatOpen.value && showMap.value,
	'view-grid': !chatOpen.value && !showMap.value,
	'view-animating': animating.value,
}));

// Same as `$case-2` in `_property-page.scss`.
const WIDE_QUERY = '(min-width: 960px), (orientation: landscape)';
let detailRequest = 0;

function detailFromArticle(article: ArticleUiModel): PropertyDetailModel {
	// Card title is "street, city, ST zip"; split it like the full detail until that arrives.
	const comma = article.title.indexOf(', ');
	return {
		title: comma > 0 ? article.title.slice(0, comma) : article.title,
		subtitle: comma > 0 ? article.title.slice(comma + 2) : '',
		attrs: article.attrs?.length ? { items: article.attrs } : null,
		album: article.img
			? {
					images: article.images ?? [article.img],
					initialIndex: 0,
					alt: article.imgAlt || article.title || '',
				}
			: null,
		record: article.fields?.length ? { heading: 'Facts', items: article.fields } : null,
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
		// Desktop: from the map view, the detail opens beside the map (half map, half detail).
		if (view.value === 'map' && window.matchMedia(WIDE_QUERY).matches) {
			detailMap.value = true;
		}
		await applyView('detail');
	}
}

watch(
	() => `${route.path}${mapCoords.value ? '?map' : ''}`,
	() => {
		const path = route.path;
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
		// The map viewport stays across filter changes.
		['ne', 'sw', 'zoom'].forEach((key) => {
			const kept = search.value.query[key];
			if (typeof kept === 'string' && kept) {
				query[key] = kept;
			}
		});
		const { geoPath } = splitStatusFromGeoPath(search.value.path.replace(/^\/property\/?/, ''));
		const path = searchCanonicalPath(geoPath, status);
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
