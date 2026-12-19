<template>
	<div ref="rootEl" class="map" :class="model.className">
		<div ref="canvasEl" class="map-canvas"></div>
		<div ref="popEl" class="map-panel" :class="[vPos, { glide }]">
			<Transition name="map-panel">
				<div
					v-if="panelMarkers.length"
					ref="cardEl"
					class="map-panel-card"
					role="dialog"
					:aria-label="panelTitle"
				>
					<ul class="map-panel-list">
						<li v-for="m in panelMarkers" :key="m.id" @click="onRowClick(m)">
							<slot v-if="!activeIds" name="popover" :marker="m">
								<Article v-if="m.article" :model="sheetArticle(m.article)" />
								<div v-else class="map-info">
									<strong v-if="m.title">{{ m.title }}</strong>
									<p v-if="m.desc">{{ m.desc }}</p>
								</div>
							</slot>
							<template v-else>
								<Article v-if="m.article" :model="sheetArticle(m.article)" />
								<List v-else :model="sheetRow(m)" />
							</template>
						</li>
					</ul>
					<button type="button" class="map-panel-close" aria-label="Close" @click="closePanel">
						&times;
					</button>
					<span class="map-panel-arrow"></span>
				</div>
			</Transition>
		</div>
		<p v-if="error" class="map-error" role="alert">{{ error }}</p>
		<!-- Overlay controls in the top right corner (e.g. a map ⇄ list switch). -->
		<div v-if="$slots.actions" class="map-actions">
			<slot name="actions"></slot>
		</div>
		<!-- Live hint while a drag takes the center out of an auto boundary. -->
		<div v-if="leaving" class="map-hint" aria-live="polite">Drop to remove boundary</div>
		<!-- Overlay controls in the top left corner. -->
		<div v-if="$slots['actions-start']" class="map-actions map-actions-start">
			<slot name="actions-start"></slot>
		</div>
	</div>
</template>

<script setup lang="ts">
import {
	computed,
	nextTick,
	onBeforeUnmount,
	onMounted,
	ref,
	shallowRef,
	useSlots,
	watch,
} from 'vue';
import Article from './Article.vue';
import List from './List.vue';
import type { ArticleUiModel } from './articleModel';
import type { ListTheme, ListUiModel } from './listModel';
import { boundaryBox, pointInBounds } from './mapModel';
import type { MapBoundaryBox, MapLatLng, MapMarker, MapMoved, MapUiModel } from './mapModel';
import { buildMergeTree, groupsAt, type MapGroup, type MapMergeTree } from './mapMerge';
import { decodePolylines } from '../../../helpers/polyline';
import { defaultMapStyle, isDarkUi, mapStyleOverlay, mapStyleRules } from './mapStyles';
import { off, on } from '../utils/event';
import { emitPhase } from './emitPhase';
import { loadGoogleMaps } from './googleMapsLoader';

const props = defineProps<{
	model: MapUiModel;
	/** Google Maps JavaScript API key. Defaults to GOOGLE_MAPS_API_KEY from .env.local. */
	apiKey?: string;
}>();

const emit = defineEmits<{
	/** A pin was clicked, or a row in the group list. */
	'marker-click': [marker: MapMarker];
	/** A group pin was clicked and its list opened. */
	'group-click': [markers: MapMarker[]];
	/** The empty map was clicked. */
	'map-click': [position: MapLatLng];
	/** User zoom finished (zoom level changed since the last idle). */
	zoomed: [zoom: number];
	/** User pan or zoom finished (viewport changed since the last idle); after `zoomed`. */
	moved: [moved: MapMoved];
	/** Boundary min/max lat/lng changed; `null` when there is no boundary. */
	'boundary-box': [box: MapBoundaryBox | null];
	/** A pin was picked, or the popover was closed (close button, Escape or a click on the map). `null` means nothing is selected. */
	select: [id: string | null];
	/** Street View overlay could not be opened for the current center. */
	'streetview-error': [];
}>();

const defaultApiKey = typeof __GOOGLE_MAPS_API_KEY__ === 'string' ? __GOOGLE_MAPS_API_KEY__ : '';
const slots = useSlots();
const rootEl = ref<HTMLElement | null>(null);
const canvasEl = ref<HTMLElement | null>(null);
const popEl = ref<HTMLElement | null>(null);
const cardEl = ref<HTMLElement | null>(null);
const error = ref('');
/** Panel sits above (`top`) or below (`bottom`) its pin. */
const vPos = ref<'top' | 'bottom'>('top');
/** True while the popover slides from one pin to another. */
const glide = ref(false);

const map = shallowRef<google.maps.Map | null>(null);
let overlay: google.maps.OverlayView | null = null;
let pinPane: Element | null = null;
let resizeObserver: ResizeObserver | null = null;
const pins = new Map<string, { data: MapMarker; el: HTMLElement }>();
let maskPolygon: google.maps.Polygon | null = null;
let outlineLines: google.maps.Polyline[] = [];
let streetView: google.maps.StreetViewPanorama | null = null;
let streetViewEl: HTMLElement | null = null;
let streetViewPin: HTMLElement | null = null;
let streetViewAt: MapLatLng | null = null;
let streetViewGen = 0;
let themeObserver: MutationObserver | null = null;
let themeMedia: MediaQueryList | null = null;
let pinningView = false;
/** What is on the map now: single pins and group pins, by item id. */
const shown = new Map<string, { item: MapGroup; el: HTMLElement }>();
/** Marker id to the item that holds it on the map now. */
let owners = new Map<string, MapGroup>();
let tree: MapMergeTree | null = null;
let lastZoom = -1;
const visibleIds = shallowRef(new Set<string>());
/** Members of the group whose list is open; `null` when the list is closed. */
const activeIds = shallowRef<string[] | null>(null);

/** Page font color; read once per theme change (applyMapStyles), not per redraw. */
let ink = '';
function inkColor() {
	return (ink ||= getComputedStyle(document.body).color);
}

/** Boundary mute level: 0 = on (solid + mask), 1 = muted (light dashes, no mask). Tweened. */
let muteLevel = props.model.boundaryMuted ? 1 : 0;
let muteFrame = 0;
const MUTE_MS = 300;

function maskFill() {
	return {
		// Page font color at 0.2: light outside the boundary in both themes; fades out when muted.
		fillColor: inkColor(),
		fillOpacity: 0.2 * (1 - muteLevel),
		strokeOpacity: 0,
		clickable: false,
		geodesic: false,
	};
}

function outlineSolid() {
	const base = { strokeColor: inkColor(), strokeWeight: 1, geodesic: true, clickable: false };
	if (!muteLevel) {
		return { ...base, strokeOpacity: 1, icons: [] };
	}
	// Muted: the solid line fades out while a dashed one (repeated dash symbol) fades in.
	return {
		...base,
		strokeOpacity: 1 - muteLevel,
		icons: [
			{
				// ink at 0.4: a lighter gray line in both themes
				icon: { path: 'M 0,-1 0,1', strokeOpacity: 0.4 * muteLevel, scale: 2 },
				offset: '0',
				repeat: '8px',
			},
		],
	};
}

function ringWinding(ring: MapLatLng[]) {
	let sum = 0;
	for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
		sum += (ring[i].lng - ring[j].lng) * (ring[i].lat + ring[j].lat);
	}
	return sum;
}

function oppositeWinding(ring: MapLatLng[], reference: MapLatLng[]) {
	const copy = [...ring];
	if (Math.sign(ringWinding(copy)) === Math.sign(ringWinding(reference))) {
		copy.reverse();
	}
	return copy;
}

/** Current viewport rectangle (padded). First path of the inverse mask. */
function outerMapBounds(): MapLatLng[] | null {
	const bounds = map.value?.getBounds();
	if (!bounds) {
		return null;
	}
	const ne = bounds.getNorthEast();
	const sw = bounds.getSouthWest();
	const padLat = (ne.lat() - sw.lat()) * 0.08;
	const spanLng = ne.lng() - sw.lng();
	const padLng = (spanLng < 0 ? spanLng + 360 : spanLng) * 0.08;
	return [
		{ lat: ne.lat() + padLat, lng: sw.lng() - padLng },
		{ lat: ne.lat() + padLat, lng: ne.lng() + padLng },
		{ lat: sw.lat() - padLat, lng: ne.lng() + padLng },
		{ lat: sw.lat() - padLat, lng: sw.lng() - padLng },
	];
}

/**
 * Inverse fill: [outerMapBounds, ...holes].
 * If `inverseBoundary` is true, fill the polygon itself instead.
 */
function boundaryPolygon(): MapLatLng[][] | null {
	if (!rings.value.length) {
		return null;
	}
	if (props.model.inverseBoundary) {
		return rings.value;
	}
	const outer = outerMapBounds();
	return outer ? [outer, ...holes.value] : null;
}

function closedRing(ring: MapLatLng[]) {
	if (!ring.length) {
		return ring;
	}
	const first = ring[0];
	const last = ring[ring.length - 1];
	if (first.lat === last.lat && first.lng === last.lng) {
		return ring;
	}
	return [...ring, first];
}

/** Decoded once per boundary change, not per bounds_changed / fit. */
const rings = computed<MapLatLng[][]>(() => {
	const decoded = props.model.boundaryEncoded ? decodePolylines(props.model.boundaryEncoded) : [];
	return [...decoded, ...(props.model.boundary ?? [])].filter((ring) => ring.length >= 3);
});

/** Rings wound against the viewport rectangle (always NW, NE, SE, SW), so they cut holes. */
const VIEW_RECT: MapLatLng[] = [
	{ lat: 1, lng: 0 },
	{ lat: 1, lng: 1 },
	{ lat: 0, lng: 1 },
	{ lat: 0, lng: 0 },
];
const holes = computed(() => rings.value.map((ring) => oppositeWinding(ring, VIEW_RECT)));

/** Ring corners, so a fit extends two points instead of every vertex. */
const boundaryBoxValue = computed(() => boundaryBox(rings.value));
const ringBounds = computed(() => {
	const b = boundaryBoxValue.value;
	return b
		? [
				{ lat: b.minLat, lng: b.minLng },
				{ lat: b.maxLat, lng: b.maxLng },
			]
		: [];
});

watch(boundaryBoxValue, (b) => emit('boundary-box', b), { immediate: true });
watch(
	() => props.model.fitKey,
	() => props.model.fitMarkers && scheduleFit(),
);

function clearBoundary() {
	maskPolygon?.setMap(null);
	maskPolygon = null;
	for (const line of outlineLines) {
		line.setMap(null);
	}
	outlineLines = [];
}

function syncMaskLayer() {
	const m = map.value;
	const paths = boundaryPolygon();
	if (!m || !paths) {
		maskPolygon?.setMap(null);
		maskPolygon = null;
		return;
	}
	if (!maskPolygon) {
		maskPolygon = new google.maps.Polygon({
			...maskFill(),
			paths,
			map: m,
		});
		return;
	}
	maskPolygon.setPaths(paths);
	maskPolygon.setMap(m);
}

function syncBoundary() {
	const m = map.value;
	if (!m || !rings.value.length) {
		clearBoundary();
		return;
	}
	for (const line of outlineLines) {
		line.setMap(null);
	}
	outlineLines = rings.value.map(
		(ring) =>
			new google.maps.Polyline({
				...outlineSolid(),
				path: closedRing(ring),
				map: m,
			}),
	);
	syncMaskLayer();
}

function recycleStreetView() {
	streetViewGen += 1;
	if (streetView) {
		google.maps.event.clearInstanceListeners(streetView);
		streetView.setVisible(false);
	}
	streetView = null;
	streetViewPin?.remove();
	streetViewPin = null;
	streetViewEl = null;
	streetViewAt = null;
}

async function syncStreetView() {
	const m = map.value;
	const name = props.model.mapStyle ?? defaultMapStyle;
	if (!m || !pinPane || mapStyleOverlay(name) !== 'streetview') {
		recycleStreetView();
		return;
	}
	const gen = (streetViewGen += 1);
	const pos = m.getCenter();
	if (!pos) {
		recycleStreetView();
		return;
	}
	// A POI dot, like the home pin: a circle with the panorama inside; it is never merged.
	if (!streetViewEl) {
		streetViewPin = document.createElement('div');
		streetViewPin.className = 'map-marker poi imageview';
		const dot = document.createElement('span');
		dot.className = 'pin map-pin poi-dot imageview-dot';
		streetViewEl = document.createElement('div');
		streetViewEl.className = 'map-imageview';
		dot.append(streetViewEl);
		streetViewPin.append(dot);
		pinPane.append(streetViewPin);
	}
	try {
		const lib = (await google.maps.importLibrary('streetView')) as google.maps.StreetViewLibrary;
		if (gen !== streetViewGen || !streetViewEl) {
			return;
		}
		const result = await new lib.StreetViewService().getPanorama({ location: pos, radius: 80 });
		if (gen !== streetViewGen || !streetViewEl) {
			return;
		}
		const location = result.data.location?.latLng ?? pos;
		streetViewAt = { lat: location.lat(), lng: location.lng() };
		positionPins();
		if (streetView) {
			streetView.setPosition(location);
			streetView.setVisible(true);
			return;
		}
		streetView = new lib.StreetViewPanorama(streetViewEl, {
			position: location,
			visible: true,
			disableDefaultUI: true,
			clickToGo: false,
			scrollwheel: false,
			motionTracking: false,
		});
	} catch {
		if (gen !== streetViewGen) {
			return;
		}
		recycleStreetView();
		emit('streetview-error');
	}
}

const PIN_EDGE = 16;
const PIN_OUT_MS = 200;
const PIN_MERGE_MS = 320;
const GROUP_COUNT_MAX = 99;
const FIT_DEBOUNCE_MS = 120;
/** Regroup pins only once the zoom has settled this long (one merge / split animation, not one per step). */
const REGROUP_DEBOUNCE_MS = 1000;
let glideTimer = 0;
let regroupTimer = 0;
let fitTimer = 0;
// fitKey of the last fit that really ran.
let doneFitKey: string | undefined;
// Set by a real user gesture on the map; only then does idle report new bounds.
let userMoved = false;
let idleZoom = -1;
let idleCenter: MapLatLng | null = null;
function markUserMove() {
	userMoved = true;
}
let pinKey = '';

const popMarker = computed(() => {
	const m = props.model.markers.find((item) => item.id === props.model.selectedId);
	return m && visibleIds.value.has(m.id) && (slots.popover || m.article || m.title || m.desc)
		? m
		: undefined;
});

const sheetMarkers = computed(() => {
	const ids = new Set(activeIds.value ?? []);
	return props.model.markers.filter((m) => ids.has(m.id));
});

/** What the panel lists: the open group's members, or the one selected pin. */
const panelMarkers = computed<MapMarker[]>(() =>
	activeIds.value ? sheetMarkers.value : popMarker.value ? [popMarker.value] : [],
);

const panelTitle = computed(() =>
	activeIds.value ? `${sheetMarkers.value.length} items` : popMarker.value?.title || 'Details',
);

/** A group row: the pin's card as `article horizontal`, or a one-row list when it has no card. */
function sheetArticle(article: ArticleUiModel): ArticleUiModel {
	return { ...article, className: `${article.className ?? ''} horizontal`.trim() };
}

function sheetRow(m: MapMarker): ListUiModel {
	return {
		size: 'tiny',
		items: [
			{
				title: m.title ?? '',
				desc: m.desc ?? '',
				sup: m.label,
				image: m.imgSrc,
				icon: m.icon,
				theme: (pinThemeClass(m.theme) || undefined) as ListTheme | undefined,
			},
		],
	};
}

function pinThemeClass(theme?: string) {
	if (!theme || theme === 'default') {
		return '';
	}
	return theme === 'primary' ? 'major active' : theme;
}

function pinElement(data: MapMarker): HTMLElement {
	const wrap = document.createElement('div');
	const theme = pinThemeClass(data.theme);
	wrap.className = `map-marker${data.anchor === 'bottom' ? ' anchor-bottom' : ''}`;
	if (data.poi) {
		// a dot (with the glyph when it has an icon); no label, image or badge
		wrap.classList.add('poi');
		const dot = document.createElement('span');
		dot.className = `pin map-pin poi-dot ${theme} ${data.className ?? ''}`
			.replace(/\s+/g, ' ')
			.trim();
		if (data.imgSrc) {
			// imageview: any image as a circle, edge to edge
			const img = document.createElement('img');
			img.src = data.imgSrc;
			img.alt = '';
			dot.append(img);
			dot.classList.add('imageview-dot');
		} else if (data.icon) {
			const i = document.createElement('i');
			i.className = data.icon;
			dot.append(i);
			dot.classList.add('has-icon');
		}
		wrap.append(dot);
		return wrap;
	}
	const custom = typeof data.html === 'function' ? data.html(data) : data.html;
	if (custom) {
		wrap.classList.add('custom');
		wrap.append(custom);
		return wrap;
	}
	const pin = document.createElement('span');
	pin.className = `pin map-pin ${theme} ${data.className ?? ''}`.replace(/\s+/g, ' ').trim();
	if (data.imgSrc) {
		const img = document.createElement('img');
		img.src = data.imgSrc;
		img.alt = '';
		pin.append(img);
		pin.classList.add('pin-img');
	} else if (data.icon && data.label) {
		const i = document.createElement('i');
		i.className = data.icon;
		pin.append(i, data.label);
		pin.classList.add('has-label', 'has-prefix');
	} else if (data.icon) {
		const i = document.createElement('i');
		i.className = data.icon;
		pin.append(i);
		pin.classList.add('has-icon');
	} else if (data.label) {
		pin.textContent = data.label;
		pin.classList.add('has-label');
	} else {
		pin.classList.add('dot');
		wrap.classList.add('dot');
	}
	if (data.sub) {
		const badge = document.createElement('span');
		badge.className = `pin-sub attr active ${data.subTheme || 'safe'}`;
		badge.textContent = data.sub;
		pin.append(badge);
	}
	wrap.append(pin);
	return wrap;
}

/** Same look, so the element can stay and only the position or title moves. */
function sameLook(a: MapMarker, b: MapMarker) {
	return (
		a.icon === b.icon &&
		a.label === b.label &&
		a.imgSrc === b.imgSrc &&
		a.theme === b.theme &&
		a.className === b.className &&
		a.sub === b.sub &&
		a.subTheme === b.subTheme &&
		a.html === b.html &&
		a.anchor === b.anchor &&
		a.poi === b.poi
	);
}

/** A round pin with the list icon and the member count. */
function groupElement(group: MapGroup): HTMLElement {
	const wrap = document.createElement('div');
	wrap.className = 'map-marker group';
	const count = group.memberIds.length;
	wrap.title = `${count} items`;
	const pin = document.createElement('span');
	pin.className = 'pin map-pin';
	const i = document.createElement('i');
	i.className = 'icon-th-list';
	const badge = document.createElement('span');
	badge.className = 'map-group-count';
	badge.textContent = count > GROUP_COUNT_MAX ? `${GROUP_COUNT_MAX}+` : String(count);
	pin.append(i, badge);
	wrap.append(pin);
	wrap.addEventListener('click', (e) => {
		e.stopPropagation();
		groupClick(group);
	});
	return wrap;
}

/**
 * Plays the exit animation (`leaving` or `merging`), then takes the pin off the map.
 * A pin shown again before that loses the class and stays.
 */
function retire(el: HTMLElement, cls: 'leaving' | 'merging' = 'leaving', ms = PIN_OUT_MS) {
	el.classList.add(cls);
	window.setTimeout(() => {
		if (el.classList.contains(cls)) {
			el.remove();
		}
	}, ms);
}

function pinClick(id: string, data: MapMarker) {
	const current = pins.get(id)?.data ?? data;
	// a property pin opens its card first, like a group; the card's row opens the detail
	if (current.article) {
		openSheet([id]);
		if (props.model.selectedId) {
			emit('select', null);
		}
		return;
	}
	closeSheet();
	emit('marker-click', current);
	emit('select', current.id);
}

function groupClick(group: MapGroup) {
	openSheet(group.memberIds);
	if (props.model.selectedId) {
		emit('select', null);
	}
	emit('group-click', sheetMarkers.value);
}

function onRowClick(m: MapMarker) {
	emit('marker-click', m);
	emit('select', m.id);
}

function openSheet(ids: string[]) {
	activeIds.value = ids;
	syncSelected();
}

function closeSheet() {
	if (activeIds.value) {
		activeIds.value = null;
		syncSelected();
	}
}

/** The item on the map that holds the open list's members. */
function activeGroup() {
	const ids = activeIds.value;
	return ids ? owners.get(ids.find((id) => owners.has(id)) ?? '') : undefined;
}

/** Keep the open list on its group: follow it into a bigger group, close it when it splits. */
function syncActive() {
	const ids = activeIds.value;
	if (!ids) {
		return;
	}
	const group = activeGroup();
	const members = new Set(group?.memberIds);
	const live = ids.filter((id) => pins.has(id));
	if (
		!group ||
		(members.size < 2 && ids.length > 1) ||
		!live.length ||
		!live.every((id) => members.has(id))
	) {
		closeSheet();
	} else if (group.memberIds.length !== ids.length) {
		openSheet(group.memberIds);
	}
}

function mergeTree() {
	const m = props.model;
	const closeOnly = m.mergeCloseOnly ?? 16;
	const radius = m.autoMerge === false ? 0 : closeOnly || (m.mergeRadius ?? 48);
	const tree = buildMergeTree(
		m.markers.filter((marker) => !marker.poi),
		radius,
		m.groupLevel ?? 13,
		closeOnly > 0,
	);
	// A POI pin is always on its own, at every zoom.
	const alone = m.markers
		.filter((marker) => marker.poi)
		.map((marker) => ({ id: marker.id, position: marker.position, memberIds: [marker.id] }));
	return {
		...tree,
		levels: tree.levels.map((level) => [...level, ...alone]),
		singles: [...tree.singles, ...alone],
	};
}

function divPoint(position: MapLatLng) {
	return overlay?.getProjection()?.fromLatLngToDivPixel(new google.maps.LatLng(position)) ?? null;
}

function placeAt(el: HTMLElement, position: MapLatLng) {
	const point = divPoint(position);
	if (point) {
		el.style.left = `${point.x}px`;
		el.style.top = `${point.y}px`;
	}
}

/** Pixel offset from the pin to `target`, for the fly-in and fly-out keyframes. */
function setOffset(el: HTMLElement, name: 'from' | 'to', target: MapLatLng, self: MapLatLng) {
	const a = divPoint(target);
	const b = divPoint(self);
	if (a && b) {
		el.style.setProperty(`--${name}-x`, `${Math.round(a.x - b.x)}px`);
		el.style.setProperty(`--${name}-y`, `${Math.round(a.y - b.y)}px`);
	}
}

/**
 * Draw the items for the current zoom. On a zoom change, pins fly into their new group
 * (zoom out) or out of their old group (zoom in); CSS runs the motion.
 */
function renderItems(byZoom: boolean) {
	if (!pinPane || !tree) {
		return;
	}
	const zoom = Math.floor(map.value?.getZoom() ?? 0);
	const zoomIn = byZoom && lastZoom >= 0 && zoom > lastZoom;
	const zoomOut = byZoom && lastZoom >= 0 && zoom < lastZoom;
	lastZoom = zoom;
	const next = groupsAt(tree, zoom);
	const nextIds = new Set(next.map((item) => item.id));
	const nextOwners = new Map<string, MapGroup>();
	for (const item of next) {
		for (const id of item.memberIds) {
			nextOwners.set(id, item);
		}
	}
	for (const [id, entry] of shown) {
		const single = entry.item.memberIds.length === 1;
		if (nextIds.has(id) && (!single || pins.get(id)?.el === entry.el)) {
			continue;
		}
		shown.delete(id);
		const target = zoomOut ? nextOwners.get(entry.item.memberIds[0]) : undefined;
		if (target && target.id !== id) {
			placeAt(entry.el, entry.item.position);
			setOffset(entry.el, 'to', target.position, entry.item.position);
			retire(entry.el, 'merging', PIN_MERGE_MS);
		} else {
			retire(entry.el);
		}
	}
	for (const item of next) {
		const current = shown.get(item.id);
		if (current) {
			current.item = item;
			continue;
		}
		const group = item.memberIds.length > 1;
		const el = group ? groupElement(item) : pins.get(item.id)?.el;
		if (!el) {
			continue;
		}
		el.classList.remove('leaving', 'merging', 'splitting', 'merged');
		const from = zoomIn ? owners.get(item.memberIds[0]) : undefined;
		if (from && from.id !== item.id) {
			setOffset(el, 'from', from.position, item.position);
			el.classList.add('splitting');
		} else if (zoomOut && group) {
			el.classList.add('merged');
		}
		pinPane.append(el);
		shown.set(item.id, { item, el });
	}
	owners = nextOwners;
	visibleIds.value = new Set(shown.keys());
	syncActive();
	syncSelected();
	positionPins();
}

function syncMarkers() {
	if (!map.value || !pinPane) {
		return;
	}
	const next = new Map(props.model.markers.map((m) => [m.id, m]));
	for (const id of pins.keys()) {
		if (!next.has(id)) {
			pins.delete(id);
		}
	}
	// New pins drop in one after another; the delay is capped so a big batch stays quick.
	let order = 0;
	for (const [id, data] of next) {
		const existing = pins.get(id);
		if (existing && existing.data === data) {
			continue;
		}
		if (existing && sameLook(existing.data, data)) {
			existing.data = data;
			existing.el.title = data.title ?? '';
			continue;
		}
		if (existing) {
			existing.el.remove();
		}
		const el = pinElement(data);
		el.style.setProperty('--i', String(Math.min(order++, 12)));
		el.title = data.title ?? '';
		if (existing) {
			el.classList.add('static');
		}
		el.addEventListener('click', (e) => {
			e.stopPropagation();
			pinClick(id, data);
		});
		pins.set(id, { data, el });
	}
	tree = mergeTree();
	renderItems(false);
	const key = [...pins.keys()].sort().join('|');
	if (props.model.fitMarkers && key !== pinKey) {
		scheduleFit(pinKey ? FIT_DEBOUNCE_MS : 0);
	}
	pinKey = key;
}

function positionPins() {
	for (const { item, el } of shown.values()) {
		placeAt(el, item.position);
	}
	if (streetViewPin && streetViewAt) {
		placeAt(streetViewPin, streetViewAt);
	}
}

/** `on`: holds the selected pin. `open`: the group whose list is open. `hover`: holds the card hovered in the result list. */
function syncSelected() {
	const id = props.model.selectedId;
	const active = activeGroup()?.id;
	for (const [key, { item, el }] of shown) {
		const on = (!!id && item.memberIds.includes(id)) || key === active;
		el.classList.toggle('on', on);
		el.classList.toggle('open', key === active);
		el.classList.toggle('hover', !!hoverId && item.memberIds.includes(hoverId));
	}
}

/** Bus `hover.result`: the result list card under the pointer, or `null`. */
let hoverId: string | null = null;
function onResultHover(id: string | null) {
	hoverId = id;
	syncSelected();
}

/** The pin the panel hangs on: the open group, or the selected single pin. */
function panelAnchor() {
	const group = activeIds.value ? activeGroup() : undefined;
	if (group) {
		const el = shown.get(group.id)?.el;
		return el ? { position: group.position, el, bottom: false } : null;
	}
	const entry = popMarker.value ? pins.get(popMarker.value.id) : undefined;
	return entry
		? { position: entry.data.position, el: entry.el, bottom: entry.data.anchor === 'bottom' }
		: null;
}

/**
 * Above the pin when there is more room above than below. CSS centers the panel on `--pin-x`,
 * clamps it inside the map and points the arrow at the pin.
 */
function placePanel() {
	const outer = popEl.value;
	const canvas = canvasEl.value;
	const anchor = panelMarkers.value.length ? panelAnchor() : null;
	const point = anchor
		? overlay?.getProjection()?.fromLatLngToContainerPixel(new google.maps.LatLng(anchor.position))
		: null;
	if (!outer || !canvas || !anchor || !point) {
		return;
	}
	const height = canvas.clientHeight;
	const pinHeight = anchor.el.offsetHeight;
	const pinTop = point.y - (anchor.bottom ? pinHeight : pinHeight / 2);
	const pinBottom = pinTop + pinHeight;
	const above = pinTop > height - pinBottom;
	outer.style.setProperty('--pin-x', `${Math.round(point.x)}px`);
	outer.style.setProperty('--pin-y', `${Math.round(above ? pinTop : pinBottom)}px`);
	vPos.value = above ? 'top' : 'bottom';
}

/** Pan (animated) so the selected pin sits fully inside the map, with a small edge inset. */
function ensureVisible() {
	const m = map.value;
	const canvas = canvasEl.value;
	const id = props.model.selectedId;
	const entry = id && shown.has(id) ? pins.get(id) : undefined;
	const proj = overlay?.getProjection();
	if (!m || !canvas || !entry || !proj || pinningView) {
		return;
	}
	const point = proj.fromLatLngToContainerPixel(new google.maps.LatLng(entry.data.position));
	if (!point) {
		return;
	}
	const scale = entry.el.classList.contains('dot') ? 1 : 1.22;
	const pinW = Math.max(entry.el.offsetWidth, 8) * scale;
	const pinH = Math.max(entry.el.offsetHeight, 8) * scale;
	const left = point.x - pinW / 2;
	const right = point.x + pinW / 2;
	const top = point.y - (entry.data.anchor === 'bottom' ? pinH : pinH / 2);
	const bottom = top + pinH;
	const width = canvas.clientWidth;
	const height = canvas.clientHeight;
	let dx = 0;
	let dy = 0;
	if (left < PIN_EDGE) {
		dx = left - PIN_EDGE;
	} else if (right > width - PIN_EDGE) {
		dx = right - (width - PIN_EDGE);
	}
	if (top < PIN_EDGE) {
		dy = top - PIN_EDGE;
	} else if (bottom > height - PIN_EDGE) {
		dy = bottom - (height - PIN_EDGE);
	}
	if (!dx && !dy) {
		return;
	}
	pinningView = true;
	m.panBy(dx, dy);
	google.maps.event.addListenerOnce(m, 'idle', () => {
		pinningView = false;
	});
}

function closePanel() {
	closeSheet();
	emit('select', null);
}

function onKeydown(e: KeyboardEvent) {
	if (e.key !== 'Escape') {
		return;
	}
	closeSheet();
	if (props.model.selectedId) {
		emit('select', null);
	}
}

function scheduleFit(delay = FIT_DEBOUNCE_MS) {
	// With a fitKey, only a new key (or the first mount) may fit.
	if (props.model.fitKey !== undefined && props.model.fitKey === doneFitKey) {
		return;
	}
	window.clearTimeout(fitTimer);
	fitTimer = window.setTimeout(() => fitBounds(), delay);
}

/** Zoom and pan to the geo boundary when there is one, else to every marker. */
function fitBounds(padding = props.model.fitPadding ?? 48) {
	const m = map.value;
	if (!m || (!pins.size && !ringBounds.value.length)) {
		return;
	}
	doneFitKey = props.model.fitKey;
	const bounds = new google.maps.LatLngBounds();
	const points = ringBounds.value.length
		? ringBounds.value
		: [...pins.values()].map(({ data }) => data.position);
	for (const point of points) {
		bounds.extend(point);
	}
	// One pin, or several on the same spot: fitBounds would zoom all the way in.
	if (bounds.getNorthEast().equals(bounds.getSouthWest())) {
		m.panTo(bounds.getCenter());
		m.setZoom(props.model.zoom ?? 14);
		google.maps.event.addListenerOnce(m, 'idle', emitMoved);
		return;
	}
	m.fitBounds(bounds, padding);
	const max = props.model.fitMaxZoom ?? 16;
	const min = props.model.fitMinZoom ?? 4;
	google.maps.event.addListenerOnce(m, 'idle', () => {
		const zoom = m.getZoom() ?? min;
		if (zoom > max || zoom < min) {
			m.setZoom(Math.min(max, Math.max(min, zoom)));
			// Wait for the clamped zoom, so `moved` carries the final bounds.
			google.maps.event.addListenerOnce(m, 'idle', emitMoved);
			return;
		}
		emitMoved();
	});
}

// A fit is a viewport change too: emit `moved` so the page can write it to the url.
function emitMoved() {
	const m = map.value;
	const c = m?.getCenter()?.toJSON();
	const b = m?.getBounds()?.toJSON();
	if (!c || !b) {
		return;
	}
	emit('moved', {
		center: c,
		ne: { lat: b.north, lng: b.east },
		sw: { lat: b.south, lng: b.west },
		byUser: false,
	});
}

function panTo(position: MapLatLng, zoom?: number) {
	map.value?.panTo(position);
	if (zoom !== undefined) {
		map.value?.setZoom(zoom);
	}
}

function mapOptions(): google.maps.MapOptions {
	const m = props.model;
	const options: google.maps.MapOptions = {
		center: m.center ?? { lat: 39.5, lng: -98.35 },
		zoom: m.zoom ?? 4,
		mapTypeId: m.mapType ?? 'roadmap',
		gestureHandling: m.gestureHandling ?? 'cooperative',
		zoomControl: m.controls?.zoom ?? true,
		mapTypeControl: m.controls?.mapType ?? false,
		fullscreenControl: m.controls?.fullscreen ?? false,
		streetViewControl: m.controls?.streetView ?? false,
		clickableIcons: !m.disablePoi,
	};
	// A mapId turns on cloud vector styling and Google then ignores JSON `styles`.
	if (m.mapId) {
		options.mapId = m.mapId;
	} else {
		options.styles = mapStyleRules(m.mapStyle ?? defaultMapStyle, isDarkUi(), m.hidePoi !== false);
	}
	return options;
}

function applyMapStyles() {
	ink = '';
	if (!map.value || props.model.mapId) {
		return;
	}
	map.value.setOptions({
		styles: mapStyleRules(
			props.model.mapStyle ?? defaultMapStyle,
			isDarkUi(),
			props.model.hidePoi !== false,
		),
	});
	styleBoundary();
}

function styleBoundary() {
	maskPolygon?.setOptions(maskFill());
	const line = outlineSolid();
	for (const item of outlineLines) {
		item.setOptions(line);
	}
}

/** Map overlays are canvas, not DOM, so CSS cannot fade them: tween the opacity per frame. */
function tweenMute(muted: boolean) {
	cancelAnimationFrame(muteFrame);
	const to = muted ? 1 : 0;
	if (window.matchMedia('(prefers-reduced-motion: reduce)').matches || !maskPolygon) {
		muteLevel = to;
		styleBoundary();
		return;
	}
	const from = muteLevel;
	const start = performance.now();
	const step = (now: number) => {
		const t = Math.min(1, (now - start) / MUTE_MS);
		muteLevel = from + (to - from) * t;
		styleBoundary();
		if (t < 1) {
			muteFrame = requestAnimationFrame(step);
		}
	};
	muteFrame = requestAnimationFrame(step);
}

/** Live drag state (auto boundary only): true = center out of the box. Cleared on idle. */
const liveOut = ref<boolean | null>(null);
const muted = computed(() => liveOut.value ?? !!props.model.boundaryMuted);
const leaving = computed(() => !!liveOut.value && !props.model.boundaryMuted);
watch(muted, tweenMute);

/** During a user move: the box (computed once per boundary) checks the center on each change. */
function checkLiveCenter() {
	if (!userMoved || !props.model.boundaryAuto || !boundaryBoxValue.value) {
		return;
	}
	const c = map.value?.getCenter()?.toJSON();
	if (c) {
		liveOut.value = !pointInBounds(c, boundaryBoxValue.value);
	}
}

function watchTheme() {
	themeMedia = window.matchMedia('(prefers-color-scheme: dark)');
	themeMedia.addEventListener('change', applyMapStyles);
	themeObserver = new MutationObserver(applyMapStyles);
	themeObserver.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
	themeObserver.observe(document.body, { attributes: true, attributeFilter: ['class'] });
}

onMounted(async () => {
	on('hover.result', onResultHover);
	emitPhase('init', 'map', rootEl.value);
	emitPhase('initialed', 'map', rootEl.value);
	emitPhase('load', 'map', rootEl.value);
	try {
		await loadGoogleMaps(props.apiKey || defaultApiKey);
		const { Map } = (await google.maps.importLibrary('maps')) as google.maps.MapsLibrary;
		if (!canvasEl.value) {
			return;
		}
		map.value = new Map(canvasEl.value, mapOptions());
		watchTheme();
		overlay = new google.maps.OverlayView();
		overlay.onAdd = () => {
			pinPane = overlay?.getPanes()?.overlayMouseTarget ?? null;
			syncMarkers();
			void syncStreetView();
		};
		overlay.onRemove = () => {
			pinPane = null;
		};
		overlay.draw = () => {
			if (Math.floor(map.value?.getZoom() ?? 0) !== lastZoom) {
				window.clearTimeout(regroupTimer);
				regroupTimer = window.setTimeout(() => renderItems(true), REGROUP_DEBOUNCE_MS);
			}
			positionPins();
			placePanel();
		};
		overlay.setMap(map.value);
		resizeObserver = new ResizeObserver(placePanel);
		document.addEventListener('keydown', onKeydown);
		map.value.addListener('click', (e: google.maps.MapMouseEvent) => {
			if (e.latLng) {
				emit('map-click', e.latLng.toJSON());
			}
			closeSheet();
			if (props.model.selectedId) {
				emit('select', null);
			}
		});
		map.value.addListener('dragstart', closePanel);
		for (const type of ['pointerdown', 'wheel', 'touchstart', 'keydown']) {
			rootEl.value?.addEventListener(type, markUserMove, { passive: true });
		}
		map.value.addListener('idle', () => {
			const bounds = map.value?.getBounds();
			const group = activeGroup();
			if (group && bounds && !bounds.contains(group.position)) {
				closeSheet();
			}
			const byUser = userMoved;
			userMoved = false;
			const zoom = map.value?.getZoom() ?? 0;
			const c = map.value?.getCenter()?.toJSON();
			const zoomChanged = zoom !== idleZoom;
			const centerChanged =
				!c || !idleCenter || c.lat !== idleCenter.lat || c.lng !== idleCenter.lng;
			idleZoom = zoom;
			idleCenter = c ?? null;
			// the page gets the drop below (boundaryMuted); drop the live override
			liveOut.value = null;
			if (!byUser || !bounds || !c) {
				return;
			}
			if (zoomChanged) {
				emit('zoomed', zoom);
			}
			// a zoom changes the viewport too, so `moved` carries its bounds
			if (centerChanged || zoomChanged) {
				const b = bounds.toJSON();
				emit('moved', {
					center: c,
					ne: { lat: b.north, lng: b.east },
					sw: { lat: b.south, lng: b.west },
					byUser: true,
				});
			}
		});
		map.value.addListener('bounds_changed', syncMaskLayer);
		map.value.addListener('center_changed', checkLiveCenter);
		syncBoundary();
		syncMarkers();
		void syncStreetView();
		emitPhase('loaded', 'map', rootEl.value);
		emitPhase('render', 'map', rootEl.value);
		emitPhase('rendered', 'map', rootEl.value);
	} catch (e) {
		error.value = e instanceof Error ? e.message : 'Google Maps failed to load.';
	}
});

// A copy, so pushing to or splicing the same array also counts as a change.
watch(() => [...props.model.markers], syncMarkers);
watch(
	() => [
		props.model.inverseBoundary,
		props.model.boundaryEncoded?.join('\n') ?? '',
		...(props.model.boundary ?? []).map((ring) => [...ring]),
	],
	() => {
		syncBoundary();
		// The boundary wins over the pins for the fit, and it often arrives after them.
		if (props.model.fitMarkers) {
			scheduleFit();
		}
	},
);
watch(
	() => props.model.selectedId,
	async () => {
		syncSelected();
		await nextTick();
		ensureVisible();
	},
);
watch(panelMarkers, async (current, previous) => {
	// Moving between two pins slides the popover; opening from nothing just fades in.
	glide.value = !!current.length && !!previous?.length && current[0].id !== previous[0].id;
	window.clearTimeout(glideTimer);
	if (glide.value) {
		glideTimer = window.setTimeout(() => (glide.value = false), 400);
	}
	await nextTick();
	resizeObserver?.disconnect();
	if (cardEl.value) {
		resizeObserver?.observe(cardEl.value);
	}
	ensureVisible();
	placePanel();
});
watch(
	() => [
		props.model.autoMerge,
		props.model.mergeRadius,
		props.model.mergeCloseOnly,
		props.model.groupLevel,
	],
	() => {
		if (pinPane) {
			tree = mergeTree();
			renderItems(false);
		}
	},
);
watch(
	() => props.model.fitMarkers,
	(on) => on && scheduleFit(0),
);
watch(
	() => props.model.disablePoi,
	(off) => map.value?.setOptions({ clickableIcons: !off }),
);
watch(
	() => [props.model.mapStyle ?? defaultMapStyle, props.model.hidePoi !== false],
	() => {
		applyMapStyles();
		void syncStreetView();
	},
);
watch(
	// A string, so a recompute with the same values is no change.
	() =>
		[props.model.center?.lat, props.model.center?.lng, props.model.zoom, props.model.mapType].join(
			',',
		),
	() => {
		const m = map.value;
		if (!m) {
			return;
		}
		m.setMapTypeId(props.model.mapType ?? 'roadmap');
		if (!props.model.fitMarkers || !pins.size) {
			if (props.model.center) {
				m.panTo(props.model.center);
			}
			if (props.model.zoom !== undefined) {
				m.setZoom(props.model.zoom);
			}
		}
	},
);

onBeforeUnmount(() => {
	emitPhase('destroy', 'map', rootEl.value);
	off('hover.result');
	for (const { el } of shown.values()) {
		el.remove();
	}
	shown.clear();
	pins.clear();
	window.clearTimeout(fitTimer);
	window.clearTimeout(glideTimer);
	window.clearTimeout(regroupTimer);
	document.removeEventListener('keydown', onKeydown);
	themeMedia?.removeEventListener('change', applyMapStyles);
	themeMedia = null;
	themeObserver?.disconnect();
	themeObserver = null;
	resizeObserver?.disconnect();
	clearBoundary();
	recycleStreetView();
	overlay?.setMap(null);
	overlay = null;
	if (map.value) {
		google.maps.event.clearInstanceListeners(map.value);
	}
	map.value = null;
	cancelAnimationFrame(muteFrame);
	emitPhase('destroyed', 'map', rootEl.value);
});

/** Live map center (a fit or pan does not emit `moved`). */
function getCenter(): MapLatLng | null {
	return map.value?.getCenter()?.toJSON() ?? null;
}

defineExpose({ fitBounds, panTo, getCenter });
</script>
