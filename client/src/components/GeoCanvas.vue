<template>
	<section class="geo-merge" aria-label="Geo canvas">
		<div
			ref="rootEl"
			class="geo-canvas"
			:class="{ 'panel-open': panel, 'view-reply': view === 'reply' }"
			@click="onClick"
			@mousemove="onMove"
		>
			<!-- Photo of the place, behind the transparent stage. Keyed: each photo fades in. -->
			<img
				v-if="photo"
				:key="photo.src"
				class="geo-canvas-photo"
				:class="{ active: photoLoaded === photo.src }"
				:src="photo.src"
				alt=""
				@load="photoLoaded = photo.src"
			/>
			<canvas ref="canvasEl" class="geo-canvas-stage" aria-hidden="true"></canvas>
			<button
				v-if="speechSupported"
				type="button"
				class="geo-canvas-mic"
				:class="{ active: listening, typing: listening || phase === 'typing' }"
				:aria-label="listening ? 'Stop voice input' : 'Voice input'"
				:aria-pressed="listening"
				@click.stop="toggleSpeech"
			>
				<i class="icon-microphone" aria-hidden="true"></i>
				<span class="geo-canvas-typing" aria-hidden="true"><i></i><i></i><i></i></span>
			</button>
			<label class="geo-canvas-input">
				<input
					ref="inputEl"
					type="text"
					aria-label="Geo query: type a place and what you want to know, Enter to run"
					placeholder="Type a place and what you want to know…"
					autocomplete="off"
					autocapitalize="off"
					spellcheck="false"
					@input="onInput"
					@keydown.enter.prevent="submit"
					@keydown.esc="closePanel"
					@focus="warmNlp"
				/>
				<!-- Auto search countdown: refills on every key, runs out when the search starts. -->
				<span
					v-if="phase === 'typing' && view === 'reply'"
					:key="typedCount"
					class="geo-canvas-fuse"
					:style="{ '--geo-canvas-fuse-ms': `${AUTO_SEARCH_MS}ms` }"
					aria-hidden="true"
				></span>
			</label>
			<!-- Bottom left, on the row of the view switch: input language, then the rating. -->
			<div class="geo-canvas-corner" @click.stop>
				<Select
					v-if="translatable"
					v-model="lang"
					class="geo-canvas-lang"
					label="Input language"
					:data="TRANSLATE_LANGS"
				/>
				<div
					v-if="!voteClosed && (rated || rawText.trim() || (parsed && searchDone))"
					class="geo-canvas-rate"
					role="group"
					aria-label="Rate this result"
				>
					<button
						type="button"
						:class="{ selected: rated === 'good' }"
						:aria-pressed="rated === 'good'"
						@click="rate('good')"
					>
						👍 Good
					</button>
					<button
						type="button"
						:class="{ selected: rated === 'bad' }"
						:aria-pressed="rated === 'bad'"
						@click="rate('bad')"
					>
						👎 Bad
					</button>
				</div>
			</div>
			<div
				v-if="choiceChip"
				class="geo-canvas-choice"
				role="group"
				:aria-label="`Which ${choiceChip.original}?`"
				@click.stop
			>
				<span>{{ choiceChip.original }}?</span>
				<button
					v-for="g in choiceChip.choices"
					:key="g.path"
					type="button"
					class="btn small pill chip"
					:class="{ selected: g.path === choiceChip.geo?.path }"
					@click="pickChoice(g)"
				>
					{{ geoLabel(g) }}
				</button>
			</div>
			<p v-if="photo" class="geo-canvas-credit" @click.stop>
				Photo:
				<a v-if="photo.credit.href" :href="photo.credit.href" target="_blank" rel="noopener">{{
					photo.credit.author
				}}</a>
				<template v-else>{{ photo.credit.author }}</template>
				<template v-if="photo.credit.license">
					·
					<a
						v-if="photo.credit.licenseHref"
						:href="photo.credit.licenseHref"
						target="_blank"
						rel="noopener"
						>{{ photo.credit.license }}</a
					>
					<template v-else>{{ photo.credit.license }}</template>
				</template>
			</p>
			<Radio v-model="view" class="geo-canvas-view" :data="VIEWS" />
			<p class="sr-only" aria-live="polite">{{ announced }}</p>
			<p
				v-if="reply && view === 'reply'"
				class="geo-canvas-reply"
				:class="[reply.tone, { typing: shown < replyText.length }]"
			>
				<template v-for="(seg, i) in shownSegments" :key="i">
					<component
						:is="seg.href ? 'a' : 'button'"
						v-if="seg.chipId"
						:href="seg.href"
						:type="seg.href ? undefined : 'button'"
						class="geo-canvas-key"
						:class="seg.kind"
						@click.stop.prevent="onKey(seg)"
						@mouseenter="scene?.focus(seg.chipId)"
						@mouseleave="onKeyLeave"
						@focus="scene?.focus(seg.chipId)"
						@blur="scene?.focus('')"
					>
						{{ seg.text }}
					</component>
					<template v-else>{{ seg.text }}</template>
				</template>
			</p>
			<ul class="geo-canvas-a11y" aria-label="Keywords and results">
				<li v-for="chip in view === 'rows' ? bench : []" :key="chip.id">
					<button
						type="button"
						class="chip"
						:class="{ fuzzy: chip.level === 'fuzzy' }"
						@focus="scene?.focus(chip.id)"
						@blur="scene?.focus('')"
						@click.stop="openBench(chip.id)"
					>
						{{ chip.kind }}: {{ chip.label }}
					</button>
				</li>
				<li v-for="m in detailMatches" :key="m.chip.id">
					<button
						type="button"
						@focus="scene?.focus(m.chip.id)"
						@blur="scene?.focus('')"
						@click.stop="openResult(m.chip.id)"
					>
						Details for {{ geoLabel(m.geo) }}
					</button>
				</li>
			</ul>
			<aside
				class="geo-canvas-panel"
				:class="{ open: panel || schoolPanel, floating: anchor, flip: anchor?.flip }"
				:style="anchor ? { '--ax': `${anchor.x}px`, '--ay': `${anchor.y}px` } : undefined"
				aria-label="Geo detail"
				@click.stop
				@focusout="onPanelFocusOut"
			>
				<template v-if="schoolPanel">
					<button
						type="button"
						class="btn small pill geo-canvas-close"
						aria-label="Close"
						@click="closePanel"
					>
						<i class="icon-close" aria-hidden="true"></i>
					</button>
					<Article :model="mapSchoolToArticle(schoolPanel, schoolFilter)" />
				</template>
				<template v-else-if="panel">
					<button
						type="button"
						class="btn small pill geo-canvas-close"
						aria-label="Close"
						@click="closePanel"
					>
						<i class="icon-close" aria-hidden="true"></i>
					</button>
					<header>
						<span class="attr">{{ panel.geo.type }}</span>
						<p class="f7">{{ panel.geo.path }}</p>
						<h2 class="f4">{{ geoLabel(panel.geo) }}</h2>
						<p>
							{{ panel.geo.lat.toFixed(4) }}, {{ panel.geo.lng.toFixed(4) }}
							<span v-if="panel.geo.population" :title="panel.geo.population.toLocaleString()">
								· <i class="icon-group" aria-hidden="true"></i>
								{{ formatShortNumber(panel.geo.population) }}</span
							>
						</p>
					</header>
					<section v-if="panel.chip">
						<h3>Matched by</h3>
						<p>
							“{{ panel.chip.original }}”
							<span v-if="panel.chip.level === 'fuzzy'"> → {{ panel.chip.label }}</span>
						</p>
					</section>
					<section v-if="panel.profile">
						<h3>Profile</h3>
						<p v-if="panel.profile.description">{{ panel.profile.description }}</p>
						<dl>
							<template v-for="row in profileRows" :key="row.label">
								<dt :class="{ hit: row.hit }">{{ row.label }}</dt>
								<dd>{{ row.value }}</dd>
							</template>
						</dl>
					</section>
					<p v-else-if="panel.loading">Loading profile…</p>
					<section>
						<h3>Reference filters</h3>
						<ul class="geo-canvas-links">
							<li v-for="link in links" :key="link.id" :class="{ active: link.id === panel.focus }">
								<a v-if="link.href" :href="link.href" @click.prevent="onPanelLink(link)">{{
									link.label
								}}</a>
								<span v-else>{{ link.label }}</span>
								<small v-if="link.note">{{ link.note }}</small>
							</li>
						</ul>
					</section>
				</template>
			</aside>
		</div>
		<section
			v-if="showResults"
			class="geo-results"
			:class="{ empty: !groups.length && !schools.length }"
			aria-label="Geo results"
		>
			<section v-for="group in groups" :key="group.type" class="geo-results-group">
				<h2 class="geo-results-type">{{ group.type }}</h2>
				<article
					v-for="item in group.items"
					:key="item.path"
					class="panel inline corner-1 geo-results-item"
					:class="{
						suggested: (item as any).suggested,
						active: finalPaths.has(item.path),
						selected: panel?.geo.path === item.path,
					}"
					tabindex="0"
					@click="openCard(item)"
					@keydown.enter="openCard(item)"
				>
					<header>
						<h3 class="f5">{{ geoLabel(item) }}</h3>
					</header>
					<p>{{ item.path }}</p>
					<footer>
						<span>{{ item.lat }}, {{ item.lng }}</span>
						<span v-if="item.population">pop {{ item.population.toLocaleString() }}</span>
					</footer>
				</article>
			</section>
			<section v-if="schools.length" class="geo-results-group">
				<h2 class="geo-results-type">school</h2>
				<div
					v-for="(card, i) in schoolCards"
					:key="schools[i].id"
					class="geo-results-item"
					@click.prevent="openSchool(schools[i])"
				>
					<Article :model="card" />
				</div>
			</section>
		</section>
		<!-- Overlay controls in the top right corner (e.g. a close button), like Map. -->
		<div v-if="$slots.actions" class="geo-actions">
			<slot name="actions"></slot>
		</div>
	</section>
</template>

<script setup lang="ts">
import debounce from 'lodash/debounce.js';
import { ref, computed, shallowRef, watch, onMounted, onBeforeUnmount } from 'vue';
import Article from './Article.vue';
import Radio from './Radio.vue';
import Select from './Select.vue';
import { formatShortNumber } from '../../../helpers/format';
import { mapSchoolToArticle } from '../../../helpers/article';
import {
	loadGeo,
	syncGeo,
	findGeoOffline,
	searchGeoOffline,
	geoParentsOffline,
	hasGeoProfile,
	geoIndexOffline,
} from '../utils/geoCache';
import {
	loadSchools,
	syncSchools,
	filterSchoolsOffline,
	searchSchoolsOffline,
} from '../utils/schoolCache';
import {
	parseSchoolQuery,
	pickSchool,
	schoolNameWords,
	type SchoolQuery,
} from '../../../helpers/schoolSearch';
import { syncPois, findAnchorsOffline, findByCategoryOffline } from '../utils/poiCache';
import { locateUser, storedUserCity, userPoint } from '../utils/userLocation';
import { showToast } from './toastModel';
import {
	poiCenter,
	poiHref,
	midpointOf,
	nearestFirst,
	type PoiQuery,
} from '../../../helpers/poiSearch';
import type { SchoolRow } from '../../../helpers/schoolSync';
import { normalizeGeoText, type GeoItem } from '../../../helpers/geoQuery';
import { METRICS } from '../../../data/comps/geoCanvasVocab.js';
import {
	benchChips,
	extractQuery,
	geoLabel,
	type Chip,
	type Parsed,
} from '../../../helpers/geoCanvas/extract';
import { buildReply, type Segment } from '../../../helpers/geoCanvas/reply';
import { segmentHref, type ReplyLinkCtx } from '../../../helpers/geoCanvas/replyLinks';
import { toFeedbackOutput, type FeedbackRating } from '../../../helpers/geoCanvas/feedback';
import { addRuntimePlace, type PlaceLookups } from '../../../helpers/geoCanvas/runtimePlace';
import { createQueryMachine, type Phase } from './geoCanvas/queryMachine';
import { tagQuery, warmNlp } from './geoCanvas/nlpClient';
import { canTranslate, NON_LATIN, toEnglishQuery, TRANSLATE_LANGS } from '../utils/translate';
import {
	buildFilterLinks,
	readField,
	type FilterLink,
} from '../../../helpers/geoCanvas/filterLinks';
import { filterQueryOf } from '../../../helpers/searchLink';
import { geoPrior, rememberPick } from './geoCanvas/learn';
import { tokenStats, type TokenStats } from './geoCanvas/tokens';
import {
	createScene,
	type Scene,
	type ResultInput,
	type GeoNodeInput,
	type LinkNodeInput,
} from './geoCanvas/scene';
import type {
	GeoCanvasModel,
	GeoCanvasPhoto,
	GeoChangeEvent,
	GeoHitEvent,
	GeoNodeClickEvent,
} from './geoCanvasModel';

const props = withDefaults(defineProps<GeoCanvasModel>(), {
	query: '',
	autofocus: true,
	showResults: true,
});
const emit = defineEmits<{
	geoHit: [GeoHitEvent];
	geoChange: [GeoChangeEvent];
	nodeClick: [GeoNodeClickEvent];
}>();

type Match = { chip: Chip; geo: GeoItem; parents: GeoItem[]; detail: boolean };
type Panel = { geo: GeoItem; chip?: Chip; profile?: any; loading: boolean; focus?: string };

const rootEl = ref<HTMLElement>();
const canvasEl = ref<HTMLCanvasElement>();
const inputEl = ref<HTMLInputElement>();
const scene = shallowRef<Scene>();
const phase = ref<Phase>('idle');
/** The user's city (located on demand): the place of a query that names none. */
const userGeo = ref<GeoItem | null>(null);

/** Locate (a query needs the user's place), then sync that state's schools and anchors so nearby search works offline. */
async function useMyLocation() {
	try {
		const near = await locateUser(geoIndexOffline());
		if (!near) return;
		userGeo.value = near.city;
		await Promise.allSettled([syncSchools([near.state]), syncPois([near.state])]);
	} catch (err) {
		// The browser asks only once per site: after a "Block" it fails at once with no pop-up.
		const code = (err as GeolocationPositionError | null)?.code;
		locationDenied.value = true;
		showToast(
			code === 1
				? 'Location is blocked for this site. Allow it in the browser (lock icon in the address bar) and try again'
				: code === 3
					? 'Finding your location took too long. Try again'
					: 'Your location is not available. Check that location services are on for this browser',
		);
	}
}
/** Set after mount so SSR markup stays the same. */
const translatable = ref(false);
// Reply state (browser only: SSR renders no reply). Offline = the browser says so, or a fetch failed.
const browserOnline = ref(true);
const fetchFailed = ref(false);
const geoReady = ref(false);
const nlpFailed = ref(false);
const locationDenied = ref(false);
const replyError = ref<'network' | 'translate' | null>(null);
/** What the reply is about: the last parse (null: nothing parsed) and its text; null: no reply yet. */
const replyInput = shallowRef<{ parsed: Parsed | null; raw: string; needCity?: boolean } | null>(
	null,
);
let waitingForGeo = false;
const onOnline = () => {
	browserOnline.value = true;
	fetchFailed.value = false;
};
const onOffline = () => (browserOnline.value = false);
const failedFetch = () => {
	fetchFailed.value = true;
	return null;
};
/** Input language: the picker's value. A new pick reruns the typed text. */
const lang = ref('auto');
watch(lang, () => {
	const text = inputEl.value!.value;
	if (!text.trim()) return;
	machine.input(text, true);
	submit();
});
/** The whole text is a known place ("Cañon City"): its accents do not make it foreign. */
function isPlaceName(text: string) {
	const name = normalizeGeoText(text.split(',')[0]);
	return !!name && normalizeGeoText(findGeoOffline(text)?.name || '') === name;
}
const parsed = shallowRef<Parsed | null>(null);
/** Places of the last search (parser signal after user location) and the user's pick from a choice. */
let previousPlaces: GeoItem[] = [];
/** A place the parser could not split (two close same-name places): ask, do not guess. */
const choiceChip = computed(() =>
	parsed.value?.chips.find((c) => c.kind === 'place' && !c.supersededBy && c.choices?.length),
);
function pickChoice(geo: GeoItem) {
	previousPlaces = [geo];
	machine.input(rawText.value, true);
	submitted.value = true;
	machine.submit();
}
const matches = shallowRef<Match[]>([]);
/** Place of the background photo: the last match, else the host's geo, else the user's city. */
const photoPath = computed<string>(
	(last) => matches.value[0]?.geo.path || last || props.geoPath || userGeo.value?.path || '',
);
const photo = shallowRef<GeoCanvasPhoto | null>(null);
const photoLoaded = ref('');
async function loadPhoto() {
	const path = photoPath.value;
	if (!path) return;
	const next = await fetch(`/api/geo/image/${path}`)
		.then((r) => (r.ok ? r.json() : null))
		.catch(() => null); // decoration only: never an error state
	if (path === photoPath.value) photo.value = next;
}
watch(photoPath, loadPhoto);
/** The user pressed Enter for this text. An auto search (debounce) with no match stays silent. */
const submitted = ref(false);
const reply = computed(() => {
	const r = replyInput.value;
	if (!r) return null;
	if (phase.value === 'noMatch' && !submitted.value) return null;
	const done = phase.value === 'completed' || phase.value === 'noMatch';
	return buildReply(r.parsed, r.raw, {
		online: browserOnline.value && !fetchFailed.value,
		geoReady: geoReady.value,
		resultCount: done ? matches.value.length : null,
		error: replyError.value,
		userGeoDenied: locationDenied.value,
		needCity: r.needCity,
		nlpFailed: nlpFailed.value,
	});
});
// Views: Chat (the friendly reply, default) or Debug (the bench + raw rows). Remembered in the browser.
const VIEWS = [
	{ value: 'reply', text: 'Chat' },
	{ value: 'rows', text: 'Debug' },
];
const VIEW_KEY = 'geoCanvasView';
const view = ref<'reply' | 'rows'>('reply');
watch(view, (v) => {
	scene.value?.setMode(v);
	try {
		localStorage.setItem(VIEW_KEY, v);
	} catch {
		// private mode: the choice lasts for this visit only
	}
});

/** The reply as one list of segments (sentences joined by a space) and the typing reveal over it. */
/** A reply keyword with its search page link (computed once per reply, not per render). */
type KeySegment = Segment & { href?: string };
const replySegments = computed<KeySegment[]>(() =>
	(reply.value?.segments || [])
		.flatMap((segs, i) => (i ? [{ text: ' ' }, ...segs] : segs))
		.map((seg) => (seg.chipId ? { ...seg, href: segmentHref(seg, replyLinks.value) } : seg)),
);
const replyText = computed(() => replySegments.value.map((s) => s.text).join(''));
const shown = ref(0);
let typingTimer: ReturnType<typeof setInterval> | undefined;
let reducedMotion = false;
const TYPE_MS = 18;
const TYPE_CHARS = 2;
const shownSegments = computed(() => {
	let left = shown.value;
	const out: KeySegment[] = [];
	for (const seg of replySegments.value) {
		if (left <= 0) break;
		out.push(left >= seg.text.length ? seg : { ...seg, text: seg.text.slice(0, left) });
		left -= seg.text.length;
	}
	return out;
});
// A new reply restarts the typing; text that only grows (the result note arrives) keeps typing on.
watch(replyText, (next, prev) => {
	clearInterval(typingTimer);
	let same = 0;
	while (same < next.length && same < prev.length && next[same] === prev[same]) same++;
	shown.value = reducedMotion || view.value === 'rows' ? next.length : Math.min(shown.value, same);
	if (shown.value >= next.length) return;
	typingTimer = setInterval(() => {
		shown.value = Math.min(next.length, shown.value + TYPE_CHARS);
		if (shown.value >= next.length) clearInterval(typingTimer);
	}, TYPE_MS);
});

/** Screen readers hear the full reply once, when the search settles (not while it types or runs). */
const announced = computed(() =>
	['idle', 'completed', 'noMatch', 'error'].includes(phase.value) ? replyText.value : '',
);
/** Hover ends: keep the canvas focus while the button itself still has keyboard focus. */
function onKeyLeave(e: MouseEvent) {
	if (e.currentTarget !== document.activeElement) scene.value?.focus('');
}

/** A keyword in the reply: a place opens its panel, a filter its links, the other choice re-runs the search. */
function onKey(seg: KeySegment) {
	const id = seg.chipId!;
	// A search page link: the host navigates, like a panel link.
	if (seg.href) {
		const path = seg.geoPath || replyLinks.value?.chipGeo.get(id);
		const geo =
			matches.value.find((m) => m.geo.path === path)?.geo || matches.value[0]?.geo || null;
		emit('nodeClick', { type: 'link', href: seg.href, geo, filterId: seg.kind!, label: seg.text });
		return;
	}
	if (seg.kind === 'choice') {
		const geo = parsed.value?.chips
			.find((c) => c.id === id)
			?.choices?.find((g) => g.path === seg.geoPath);
		if (geo) pickChoice(geo);
	} else if (seg.kind === 'place' && matches.value.find((m) => m.chip.id === id)?.detail) {
		openResult(id);
	} else openBench(id);
}

/** Search page link of each reply keyword (set after a search). */
const replyLinks = shallowRef<ReplyLinkCtx | null>(null);

/** Enter: an empty box gets a friendly nudge, text runs now. */
function submit() {
	submitted.value = true;
	if (inputEl.value!.value.trim()) return machine.submit();
	replyError.value = null;
	replyInput.value = { parsed: null, raw: '' };
}
/** Schools of the matched places (or found by name) for the school words of the query. */
const schools = shallowRef<SchoolRow[]>([]);
/** School rows as no-photo cards: rating circle, level, district. */
const schoolCards = computed(() =>
	schools.value.map((s) => mapSchoolToArticle(s, schoolFilter.value)),
);
/** Query of the root filter link ("rent"): school links search homes with it. */
const schoolFilter = ref('');
const SCHOOLS_SHOWN = 5;
const panel = ref<Panel | null>(null);
/** The school picked in the list; its article shows in the side panel. */
const schoolPanel = ref<SchoolRow | null>(null);
const stats = ref<TokenStats | null>(null);
/** Rating of the current interpretation; a new query resets it. */
const rated = ref<FeedbackRating | ''>('');
/** What the extractor saw for the current interpretation (sent with a rating). */
let lastInput = { raw: '', query: '', tagged: false };
const profiles = new Map<string, Promise<any>>();
/** Link / POI node id → the event its click emits (the host navigates, not the canvas). */
const nodeEvents = new Map<string, GeoNodeClickEvent>();
/** School nodes on the canvas: an info node opens its article, not a page. */
const schoolNodes = new Map<string, SchoolRow>();
/** Nearest places of a kind per place. A named POI lists every match (up to NAMED_MAX). */
const POI_NODES = 10;
const NAMED_MAX = 50;
/** Category search area around a place center; each pick then links homes within its radius. */
const CATEGORY_MILES = 10;
/** "near me" with no radius typed: homes within this many miles of the user's point. */
const NEAR_ME_MILES = 2;
/** The clicked node the detail panel floats next to (canvas px); null = docked panel. */
const anchor = ref<{ x: number; y: number; flip: boolean } | null>(null);

function anchorTo(id: string) {
	const at = scene.value?.nodeAt(id);
	const width = canvasEl.value?.clientWidth || 0;
	anchor.value = at ? { ...at, flip: at.x > width / 2 } : null;
}
let frame = 0;
let observer: ResizeObserver | undefined;
let cancelFit: (() => void) | undefined;
const RESIZE_DEBOUNCE_MS = 150;
let themeObserver: MutationObserver | undefined;

const bench = computed(() => (parsed.value ? benchChips(parsed.value) : []));
/** Geo search results (the old /geo cards) for the places the canvas resolved. */
const RESULTS_PER_TYPE = 5;
const groups = computed(() => {
	const byType = new Map<string, GeoItem[]>();
	for (const m of matches.value) {
		for (const g of searchGeoOffline(`${m.geo.name} ${m.geo.state}`, RESULTS_PER_TYPE)) {
			const list = byType.get(g.type) || [];
			for (const item of g.items as GeoItem[]) {
				if (list.length < RESULTS_PER_TYPE && !list.some((x) => x.path === item.path))
					list.push(item);
			}
			byType.set(g.type, list);
		}
	}
	return [...byType].filter(([, items]) => items.length).map(([type, items]) => ({ type, items }));
});
const finalPaths = computed(() => new Set(matches.value.map((m) => m.geo.path)));

function openCard(item: GeoItem) {
	scene.value?.select(item.path);
	openPanel(item, matches.value.find((m) => m.geo.path === item.path)?.chip);
}

const detailMatches = computed(() => matches.value.filter((m) => m.detail));
const links = computed(() =>
	panel.value && parsed.value
		? buildFilterLinks(parsed.value, panel.value.geo, panel.value.profile)
		: [],
);
const profileRows = computed(() => {
	const profile = panel.value?.profile;
	if (!profile) return [];
	const asked = new Set(parsed.value?.metrics.map((m) => m.key));
	return METRICS.filter((m) => m.field)
		.map((m) => ({ m, value: readField(profile, m.field) }))
		.filter((r) => r.value !== null)
		.map(({ m, value }) => ({
			label: m.label,
			hit: asked.has(m.key),
			value:
				m.unit === '$'
					? `$${value!.toLocaleString()}`
					: m.unit === '%'
						? `${value}%`
						: value!.toLocaleString(),
		}))
		.sort((a, b) => Number(b.hit) - Number(a.hit));
});

/** Text in the input now (the canvas raw line). Only a vote clears it. */
const rawText = ref('');
const searchDone = computed(() => phase.value === 'completed' || phase.value === 'noMatch');

function clearInput() {
	inputEl.value!.value = '';
	rawText.value = '';
}

/** How long the vote stays open to change (good ↔ bad) before it is sent. */
const VOTE_OPEN_MS = 5000;
/** The window ended and the vote went out: hide the buttons until the next typing. */
const voteClosed = ref(false);
let pendingVote: { body: Record<string, unknown>; timer: number } | null = null;

/** Send the held vote now (window over, new typing, or page hidden). Fire and forget. */
function sendVote() {
	const vote = pendingVote;
	if (!vote) return;
	pendingVote = null;
	clearTimeout(vote.timer);
	voteClosed.value = true;
	fetch('/api/geo-canvas/feedback', {
		method: 'POST',
		headers: { 'Content-Type': 'application/json' },
		body: JSON.stringify(vote.body),
		keepalive: true,
	}).catch(() => {});
}

/**
 * Vote on the last search, or on typed text that never ran (stuck before a search).
 * The vote is held VOTE_OPEN_MS so the user can switch it; one record is sent.
 */
function rate(rating: FeedbackRating) {
	if (pendingVote) {
		pendingVote.body.rating = rating;
		rated.value = rating;
		return;
	}
	if (rated.value) return;
	const searched = !!parsed.value && searchDone.value;
	if (!searched && !rawText.value.trim()) return;
	rated.value = rating;
	// City only, never the point: a "nearest office" report can't be replayed without it.
	const near = userGeo.value ? `${userGeo.value.name} ${userGeo.value.state}` : undefined;
	const body = {
		rating,
		input: searched
			? { ...lastInput, lang: lang.value, searched: true, near }
			: {
					raw: rawText.value.trim(),
					query: '',
					tagged: false,
					lang: lang.value,
					searched: false,
					near,
				},
		output: searched ? toFeedbackOutput(parsed.value!) : null,
		page: { ua: matchMedia('(pointer: coarse)').matches ? 'mobile' : 'desktop' },
	};
	pendingVote = { body, timer: window.setTimeout(sendVote, VOTE_OPEN_MS) };
	clearInput();
	// Text that never ran: drop its pending auto search now, not when the vote is sent (by then
	// the user may be typing something new).
	if (!searched) machine.input('');
}

let lastRaw = '';
/** Pause after the last key before the auto search runs (also the countdown line's length). */
const AUTO_SEARCH_MS = 2000;
/** Bumped per key: re-keys the countdown line so it restarts. */
const typedCount = ref(0);
const machine = createQueryMachine({
	debounceMs: AUTO_SEARCH_MS,
	onPhase(next) {
		phase.value = next;
		scene.value?.setPhase(next);
		// A search started (auto or Enter): voice input stops.
		if (next === 'converting') speech?.stop();
		if (next === 'typing' || next === 'converting') {
			replyError.value = null;
			fetchFailed.value = false;
			locationDenied.value = false;
			replyInput.value = null;
			replyLinks.value = null;
		}
		if (next === 'typing') {
			sendVote();
			voteClosed.value = false;
			submitted.value = false;
			rated.value = '';
			schools.value = [];
		}
		if (next === 'error') {
			replyError.value = 'network';
			replyInput.value = { parsed: null, raw: lastRaw };
		}
		if (next === 'typing' || next === 'idle') {
			parsed.value = null;
			matches.value = [];
			stats.value = null;
			panel.value = null;
		}
	},
	async run(raw, ctx) {
		lastRaw = raw;
		ctx.phase('converting');
		if (!geoReady.value) {
			// The place data is still loading: say so, and run again once it is in.
			waitingForGeo = true;
			replyInput.value = { parsed: null, raw };
			ctx.phase('idle');
			return;
		}
		const keep = !translatable.value || (lang.value === 'auto' && isPlaceName(raw));
		const text = keep ? raw : await toEnglishQuery(raw, lang.value);
		if (ctx.stale()) return;
		if (text === raw && translatable.value && NON_LATIN.test(raw)) {
			// Translation gave nothing back: ask for English instead of guessing.
			replyError.value = 'translate';
			replyInput.value = { parsed: null, raw };
			ctx.phase('idle');
			return;
		}
		const tags = await tagQuery(text);
		if (ctx.stale()) return;
		nlpFailed.value = !tags;
		const result = extractQuery(text, tags, geoIndexOffline(), geoPrior, {
			user: userGeo.value,
			previous: previousPlaces,
		});
		const schoolQuery = parseSchoolQuery(text);
		// No place typed: anchor, school name or the user's city (shared with the feedback replay).
		const source = await addRuntimePlace(result, text, userGeo.value, placeLookups, ctx.stale);
		if (source === 'stale') return;
		// "near me": the point, not only the city (a city from an earlier page has no point yet).
		const nearMe = result.chips.some(
			(c) => c.dimension?.derive === 'userLocation' && !c.supersededBy,
		);
		if (nearMe && !userPoint()) {
			await useMyLocation();
			if (ctx.stale()) return;
		}
		if (source === 'none' || source === 'locate') {
			replyInput.value = { parsed: result, raw };
			ctx.phase('idle');
			return;
		}
		const poiQuery = result.chips.find((c) => c.dimension?.poi && !c.supersededBy)?.dimension?.poi;
		// "gym in Texas": a state has no useful center, so it needs the user's point in that state.
		const states = result.chips.filter(
			(c) => c.kind === 'place' && !c.supersededBy && c.geo?.type === 'state',
		);
		const isStateWide = poiQuery?.kind === 'category' && states.length > 0;
		if (isStateWide && !userGeo.value) {
			await useMyLocation();
			if (ctx.stale()) return;
		}
		const needCity = isStateWide && states.some((c) => c.geo!.state !== userGeo.value?.state);
		// Typed place: distances from its center. Only a POI or school: from the user.
		const isTyped = source === 'typed';
		const centerOf = (geo: GeoItem) => poiCenter(geo, isTyped, userGeo.value, userPoint());
		replyInput.value = { parsed: result, raw, needCity };
		lastInput = { raw, query: text, tagged: !!tags?.length };
		rated.value = '';
		parsed.value = result;
		const chips = benchChips(result);
		// The parse animation plays while the real work (match, school / POI / profile fetches) runs.
		const parseShown = scene.value!.setParsed(chips, performance.now());
		const list: ResultInput[] = [];
		const geos = new Map<string, GeoNodeInput>();
		const found: Match[] = [];
		for (const chip of result.chips.filter((c) => c.kind === 'place' && !c.supersededBy)) {
			const geo = chip.geo || findGeoOffline(chip.label);
			if (!geo) {
				list.push({ chipId: chip.id, label: chip.label, state: 'none', chain: [] });
				continue;
			}
			const parents = geoParentsOffline(geo);
			for (const g of [geo, ...parents]) {
				geos.set(g.path, { id: g.path, label: g.name, geoType: g.type, lat: g.lat, lng: g.lng });
			}
			const detail = hasGeoProfile(geo.path);
			found.push({ chip, geo, parents, detail });
			list.push({
				chipId: chip.id,
				label: geoLabel(geo),
				state: detail ? 'detail' : 'matched',
				chain: [geo, ...parents].map((g) => g.path),
			});
		}
		result.entities.forEach((e, i) => (e.matched = list[i]?.state !== 'none'));
		// In parallel: recommended schools per place (the state syncs first; only changed states
		// download) and the profiles for filtered listing links (median for budget / luxury).
		const work = Promise.all([
			schoolQuery && found.length
				? findSchools(text, schoolQuery, found, source === 'user' ? centerOf : null)
				: new Map<string, SchoolRow[]>(),
			Promise.all(found.map((m) => (m.detail ? profileOf(m.geo.path) : null))),
			poiQuery && found.length ? findPois(poiQuery, found, centerOf) : new Map<string, PoiPick[]>(),
		]);
		if (!(await ctx.wait(parseShown))) return;
		ctx.phase('matching');
		matches.value = found;
		if (found.length) previousPlaces = found.map((m) => m.geo);
		const [schoolsByGeo, profilesOf, poisByGeo] = await work;
		if (ctx.stale()) return;
		nodeEvents.clear();
		schoolNodes.clear();
		const linkNodes: LinkNodeInput[] = [];
		// The first filter link of a geo ("rent", or "all filters") is the root of its nearby list.
		const rootOf = new Map<string, string>();
		const rootHref = new Map<string, string>();
		// Geo path → its listing filters: the POI and area links of that geo keep them.
		const filterOf = new Map<string, string>();
		schoolFilter.value = '';
		found.forEach((m, i) => {
			if (filterOf.has(m.geo.path)) return;
			const geoLinks = buildFilterLinks(result, m.geo, profilesOf[i]);
			const filterQuery = filterQueryOf(geoLinks.find((l) => l.href)?.href || '');
			filterOf.set(m.geo.path, filterQuery);
			schoolFilter.value ||= filterQuery;
			// Only a POI or school was typed: its own links, no city search the user did not ask for.
			const hasPicks = poisByGeo.get(m.geo.path)?.length || schoolsByGeo.get(m.geo.path)?.length;
			if (!isTyped && hasPicks) return;
			for (const l of geoLinks) {
				if (!l.href) continue;
				const id = `link:${m.geo.path}:${l.id}`;
				nodeEvents.set(id, {
					type: 'link',
					href: l.href,
					geo: m.geo,
					filterId: l.id,
					label: l.label,
				});
				linkNodes.push({ id, geoId: m.geo.path, label: l.label.split(' · ').slice(1).join(' · ') });
				if (rootOf.has(m.geo.path)) continue;
				rootOf.set(m.geo.path, id);
				rootHref.set(m.geo.path, l.href);
			}
		});
		const [poiGeo, poiList] = [...poisByGeo].find(([, list]) => list.length) || [];
		const firstPoi = poiList?.[0];
		const firstSchool = [...schoolsByGeo.values()].find((list) => list.length)?.[0];
		replyLinks.value = {
			geoHref: rootHref,
			chipGeo: new Map(found.map((m) => [m.chip.id, m.geo.path])),
			poiHref: firstPoi && poiHref(firstPoi, firstPoi.miles, filterOf.get(poiGeo!)),
			schoolHref: firstSchool && mapSchoolToArticle(firstSchool, schoolFilter.value).href,
			schoolChipId: result.chips.find((c) => c.dimension?.type === 'school' && !c.supersededBy)?.id,
			choiceHref: new Map(
				result.chips
					.flatMap((c) => c.choices || [])
					.map((g) => {
						const href = buildFilterLinks(result, g, null).find((l) => l.href)?.href;
						return [g.path, href || ''];
					})
					.filter(([, href]) => href) as [string, string][],
			),
		};
		// Top schools hang under the root filter link as info nodes: a pick shows the school's article.
		for (const [geoId, list] of schoolsByGeo) {
			for (const s of list) {
				const id = `school:${geoId}:${s.id}`;
				schoolNodes.set(id, s);
				const label = s.rating ? `${s.name} · ${s.rating}/10` : s.name;
				linkNodes.push({ id, geoId: rootOf.get(geoId) || geoId, label, info: true });
			}
		}
		// POI picks (a workplace, or the nearest places of a kind) link to homes around each one.
		for (const [geoId, list] of poisByGeo) {
			for (const p of list) {
				const id = `poi:${geoId}:${p.id}`;
				nodeEvents.set(id, {
					type: 'poi',
					href: poiHref(p, p.miles, filterOf.get(geoId)),
					geo: found.find((m) => m.geo.path === geoId)?.geo || null,
					poi: p,
				});
				linkNodes.push({
					id,
					geoId: rootOf.get(geoId) || geoId,
					label: `${p.name} · ${p.miles} mi`,
				});
			}
		}
		// Search-area links ("within an hour of Austin", "halfway between …") hang under the root.
		const addLink = (id: string, geo: GeoItem, filterId: string, label: string, href: string) => {
			nodeEvents.set(id, { type: 'link', href, geo, filterId, label });
			linkNodes.push({ id, geoId: rootOf.get(geo.path) || geo.path, label });
		};
		const radius = result.chips.find((c) => c.dimension?.type === 'radius' && !c.supersededBy);
		const miles = radius?.dimension?.miles;
		if (miles) {
			for (const m of found) {
				const href = poiHref({ lat: m.geo.lat, lng: m.geo.lng }, miles, filterOf.get(m.geo.path));
				addLink(`radius:${m.geo.path}`, m.geo, 'radius', radius!.label, href);
			}
		}
		// "find a house close to me": homes around the user's own point.
		const point = nearMe ? userPoint() : null;
		const home = point && (found.find((m) => m.geo.path === userGeo.value?.path) || found[0]);
		if (point && home) {
			const r = miles ?? NEAR_ME_MILES;
			const href = poiHref(point, r, filterOf.get(home.geo.path));
			addLink('nearMe', home.geo, 'nearMe', `Near you · ${r} mi`, href);
		}
		const midway = result.chips.some((c) => c.dimension?.type === 'midpoint' && !c.supersededBy);
		if (midway && found.length >= 2) {
			const [a, b] = found;
			const mid = midpointOf(a.geo, b.geo);
			const r = miles ?? mid.miles;
			const id = `midpoint:${a.geo.path}:${b.geo.path}`;
			const href = poiHref(mid, r, filterOf.get(a.geo.path));
			addLink(id, a.geo, 'midpoint', `Midpoint · ${r} mi`, href);
		}
		const { total, lineDone } = scene.value!.setResults(
			list,
			[...geos.values()],
			performance.now(),
			linkNodes,
		);
		ctx.phase('propagating');
		if (!(await ctx.wait(lineDone))) return;
		// The active line is refreshed: what it sends vs what was typed.
		stats.value = tokenStats(text, [
			...found.map((m) => geoLabel(m.geo)),
			// Filters are sent as the raw words that named them ("2b", "under 600k").
			...chips.filter((c) => c.kind !== 'place').map((c) => c.original),
		]);
		scene.value!.setStats(stats.value, performance.now());
		if (!(await ctx.wait(Math.max(0, total - lineDone)))) return;
		const done = found.length ? 'completed' : 'noMatch';
		ctx.phase(done);
		emit('geoHit', {
			query: text,
			phase: done,
			matches: found.map((m) => m.geo),
			schools: schools.value,
		});
	},
});

/** Where the distances of a place's POIs are measured from (`poiCenter`); null = no such point. */
type CenterOf = (geo: GeoItem) => { lat: number; lng: number } | null;

/**
 * Sync the matched states' schools, then recommend the best schools of each place. `centerOf`: search
 * around that point (the user's) instead of the place center.
 */
async function findSchools(
	text: string,
	q: SchoolQuery,
	found: Match[],
	centerOf: CenterOf | null,
) {
	try {
		await syncSchools([...new Set(found.map((m) => m.geo.state))]);
	} catch {
		// offline: search what is stored
		fetchFailed.value = true;
	}
	const name = schoolNameWords(
		text,
		// A place taken from a school name keeps those words for the name lookup.
		found.filter((m) => !/^place:(school|user):/.test(m.chip.id)).map((m) => m.chip.original),
	);
	const search = (query: SchoolQuery, size = SCHOOLS_SHOWN) =>
		new Map(
			found.map((m) => [
				m.geo.path,
				searchSchoolsOffline({ ...m.geo, ...centerOf?.(m.geo) }, query, size),
			]),
		);
	// Leftover words may be a school name; drop them when nothing matches.
	// A named search lists every match in the area.
	let byGeo = name.length
		? search({ ...q, name, fuzzy: true }, Infinity)
		: new Map<string, SchoolRow[]>();
	const isNamed = [...byGeo.values()].some((list) => list.length);
	if (!isNamed) byGeo = search(q);
	const seen = new Map<string, SchoolRow>();
	for (const list of byGeo.values()) for (const s of list) seen.set(s.id, s);
	schools.value = [...seen.values()].slice(0, isNamed ? undefined : SCHOOLS_SHOWN);
	return byGeo;
}

/**
 * City of a named anchor's site (`/api/poi/anchor`) for a query that names no place: the site
 * nearest the user's city ("I work at NVIDIA" in Texas → its Austin office).
 */
const placeLookups: PlaceLookups = {
	findGeo: findGeoOffline,
	async findSchool(q) {
		await loadSchools();
		const name = q.name ?? [];
		const stored = pickSchool(filterSchoolsOffline({ ...q, fuzzy: true }), name);
		// The server knows every state: which match is nearest, and whether the name is unique.
		if (!name.length) return stored;
		// Ask the server (all states), then store that state.
		const query = new URLSearchParams({ name: name.join(' ') });
		if (q.level?.length) query.set('level', q.level.join(','));
		if (q.near) {
			query.set('lat', q.near.lat.toFixed(3));
			query.set('lng', q.near.lng.toFixed(3));
		}
		const found = await fetch(`/api/school/find?${query}`)
			.then((r) => (r.ok ? r.json() : null))
			.catch(failedFetch);
		const match = pickSchool(found?.rows || [], name);
		if (!match) return stored;
		await syncSchools([match.school.state]).catch(() => {});
		return match;
	},
	anchorPlace,
	async locate() {
		await useMyLocation();
		return userGeo.value;
	},
};

async function anchorPlace(name: string, near: GeoItem): Promise<GeoItem | null> {
	const query = new URLSearchParams({
		name,
		lat: near.lat.toFixed(3),
		lng: near.lng.toFixed(3),
	});
	const data = await fetch(`/api/poi/anchor?${query}`)
		.then((r) => (r.ok ? r.json() : null))
		.catch(failedFetch);
	const row = data?.rows?.[0];
	return row ? findGeoOffline(`${row.city} ${row.state}`) || null : null;
}

type PoiPick = { id: string; name: string; lat: number; lng: number; miles: number };

/**
 * POIs per matched place from the stored packs (the states sync first): a named anchor (else a
 * school of that name: "like Harker"), or the places of a kind, nearest `centerOf` the place first.
 * Kinds the pack does not carry (cafes, parks) give none.
 */
async function findPois(q: PoiQuery, found: Match[], centerOf: CenterOf) {
	const toPoiPick = (id: string, name: string, lat: unknown, lng: unknown): PoiPick => ({
		id,
		name,
		lat: Number(lat),
		lng: Number(lng),
		miles: q.radiusMiles,
	});
	const byGeo = new Map<string, PoiPick[]>();
	if (q.kind === 'category' && q.name) return byGeo;
	const states = [...new Set(found.map((m) => m.geo.state))];
	// offline: search what is stored. Schools sync alongside, for a name no POI has ("Harker").
	const schools = q.kind === 'anchor' ? syncSchools(states).catch(failedFetch) : null;
	await syncPois(states).catch(failedFetch);
	for (const m of found) {
		const center = centerOf(m.geo);
		const isState = m.geo.type === 'state';
		const name = q.kind === 'anchor' ? q.name : undefined;
		let rows: { id: string; name: string; lat: string; lng: string; city?: string }[] = [];
		if (name) rows = findAnchorsOffline(name, m.geo.state, isState ? undefined : m.geo, NAMED_MAX);
		else if (center)
			rows = findByCategoryOffline(q.categoryIds, m.geo.state, center, CATEGORY_MILES, POI_NODES);
		// Named: researched office, then name match, then nearest. A kind of place: nearest only.
		rows = nearestFirst(rows, center, name);
		// A named place lists all its sites in the best one's city; in a state, all of them.
		if (name && !isState) rows = rows.filter((r) => r.city === rows[0]?.city);
		if (!rows.length && schools) {
			await schools;
			rows = filterSchoolsOffline({ name: q.name!.split(' ') }, m.geo.state)
				.slice(0, POI_NODES)
				.map((r) => ({ ...r, id: `school:${r.id}` }));
		}
		byGeo.set(
			m.geo.path,
			rows.map((r) => toPoiPick(r.id, r.name, r.lat, r.lng)),
		);
	}
	return byGeo;
}

// Voice input (Web Speech API, Chrome / Edge / Safari): speech → text in the input, the auto search or Enter runs it.
type SpeechCtor = new () => {
	lang: string;
	interimResults: boolean;
	onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
	onend: (() => void) | null;
	start(): void;
	stop(): void;
};
/** Set after mount so SSR markup stays the same. */
const speechSupported = ref(false);
const listening = ref(false);
let speech: InstanceType<SpeechCtor> | null = null;

function speechCtor(): SpeechCtor | undefined {
	const w = window as unknown as {
		SpeechRecognition?: SpeechCtor;
		webkitSpeechRecognition?: SpeechCtor;
	};
	return w.SpeechRecognition || w.webkitSpeechRecognition;
}

function toggleSpeech() {
	if (listening.value) return speech?.stop();
	const Ctor = speechCtor();
	if (!Ctor) return;
	speech = new Ctor();
	speech.lang = lang.value === 'auto' ? navigator.language || 'en-US' : lang.value;
	speech.interimResults = true;
	speech.onresult = (e) => {
		const results = Array.from(e.results);
		const text = results.map((r) => r[0].transcript).join('');
		inputEl.value!.value = text;
		rawText.value = text;
		machine.input(text);
	};
	speech.onend = () => {
		listening.value = false;
	};
	listening.value = true;
	inputEl.value!.focus();
	speech.start();
}

function onInput() {
	rawText.value = inputEl.value!.value;
	typedCount.value++;
	if (!rawText.value.trim()) replyInput.value = null;
	machine.input(inputEl.value!.value);
}

function profileOf(path: string) {
	if (!profiles.has(path)) {
		profiles.set(
			path,
			fetch(`/api/geo/profile/${path}`)
				.then((r) => (r.ok ? r.json() : null))
				.catch(failedFetch),
		);
	}
	return profiles.get(path)!;
}

async function openPanel(geo: GeoItem, chip?: Chip, focus?: string) {
	schoolPanel.value = null;
	const withProfile = hasGeoProfile(geo.path);
	anchorTo(geo.path);
	panel.value = { geo, chip, loading: withProfile, focus };
	emit('geoChange', { geo, chip });
	if (!withProfile) return;
	const profile = await profileOf(geo.path);
	if (panel.value?.geo.path === geo.path) panel.value = { ...panel.value, profile, loading: false };
}

function openResult(chipId: string) {
	const m = matches.value.find((x) => x.chip.id === chipId);
	if (!m?.detail) return;
	rememberPick(m.geo.path);
	scene.value?.select(m.geo.path);
	openPanel(m.geo, m.chip);
}

/** A bench chip: highlight its edges and show the filters it makes for the first match. */
function openBench(chipId: string) {
	scene.value?.select(chipId);
	const chip = parsed.value?.chips.find((c) => c.id === chipId);
	const m = matches.value.find((x) => x.chip.id === chipId) || matches.value[0];
	emit('nodeClick', { type: 'bench', chip, geo: m?.geo || null });
	if (m) openPanel(m.geo, chip?.kind === 'place' ? chip : m.chip, chipId);
}

/** A school in the list: its school article in the side panel, not a page link. */
function openSchool(school: SchoolRow, nodeId = '') {
	if (nodeId) anchorTo(nodeId);
	else anchor.value = null;
	panel.value = null;
	schoolPanel.value = school;
}

/** A panel filter link: emitted, never followed here. */
function onPanelLink(link: FilterLink) {
	if (!panel.value || !link.href) return;
	emit('nodeClick', {
		type: 'link',
		href: link.href,
		geo: panel.value.geo,
		filterId: link.id,
		label: link.label,
	});
}

/** Focus leaving the panel for another element closes it. */
function onPanelFocusOut(e: FocusEvent) {
	const to = e.relatedTarget as Node | null;
	if (to && !(e.currentTarget as HTMLElement).contains(to)) closePanel();
}

function closePanel() {
	anchor.value = null;
	panel.value = null;
	schoolPanel.value = null;
	scene.value?.select('');
	inputEl.value?.focus();
}

function point(e: MouseEvent) {
	const box = canvasEl.value!.getBoundingClientRect();
	return scene.value?.hit(e.clientX - box.left, e.clientY - box.top) || null;
}

function onClick(e: MouseEvent) {
	const hit = point(e);
	if (hit?.type === 'result') return openResult(hit.id);
	if (hit?.type === 'bench') return openBench(hit.id);
	if (hit?.type === 'node' && schoolNodes.has(hit.id)) {
		const school = schoolNodes.get(hit.id)!;
		const geoPath = hit.id.split(':')[1];
		scene.value?.select(hit.id);
		emit('nodeClick', {
			type: 'school',
			school,
			geo: matches.value.find((m) => m.geo.path === geoPath)?.geo || null,
		});
		return openSchool(school, hit.id);
	}
	if (hit?.type === 'node' && nodeEvents.has(hit.id)) {
		emit('nodeClick', nodeEvents.get(hit.id)!);
		return;
	}
	if (hit?.type === 'node') {
		const m = matches.value.find((x) => x.geo.path === hit.id);
		const geo = m?.geo || matches.value.flatMap((x) => x.parents).find((g) => g.path === hit.id);
		scene.value?.select(hit.id);
		if (!geo) return;
		emit('nodeClick', { type: 'geo', geo, chip: m?.chip });
		return openPanel(geo, m?.chip);
		return;
	}
	// A click on empty canvas closes the open panel.
	if (anchor.value || panel.value || schoolPanel.value) return closePanel();
	if (!(e.target as HTMLElement).closest('input, select')) inputEl.value?.focus();
}

function onMove(e: MouseEvent) {
	rootEl.value!.classList.toggle('pointer', !!point(e));
}

// Frame budget: up to 60 fps while something moves, 12 fps for the slow idle drift.
// The 2 ms slack keeps the cap from skipping a frame on rAF jitter (judder).
// (rAF itself stops while the tab is hidden.)
const BUSY_MS = 1000 / 60 - 2;
const IDLE_MS = 1000 / 12 - 2;
// The ambient backdrop drifts slowly: 30 fps is smooth enough and halves the idle cost.
const AMBIENT_MS = 1000 / 30 - 2;
let drawnAt = 0;
function loop(now: number) {
	frame = requestAnimationFrame(loop);
	const input = inputEl.value!;
	scene.value!.setRaw(input.value, input.selectionStart ?? 0, input.selectionEnd ?? 0, now);
	const s = scene.value!;
	const budget = s.busy(now) ? BUSY_MS : s.ambientActive() ? AMBIENT_MS : IDLE_MS;
	if (now - drawnAt < budget) return;
	drawnAt = now;
	s.draw(now);
}

onMounted(async () => {
	window.addEventListener('pagehide', sendVote);
	const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
	reducedMotion = reduced;
	scene.value = createScene(canvasEl.value!, reduced);
	try {
		view.value = localStorage.getItem(VIEW_KEY) === 'rows' ? 'rows' : 'reply';
	} catch {
		// storage blocked: keep the default
	}
	scene.value.setMode(view.value);
	const fit = () => scene.value!.resize(rootEl.value!.clientWidth, rootEl.value!.clientHeight);
	fit();
	// Resize once, after the size has stopped changing for RESIZE_DEBOUNCE_MS.
	const fitLater = debounce(fit, RESIZE_DEBOUNCE_MS);
	cancelFit = () => fitLater.cancel();
	observer = new ResizeObserver(() => fitLater());
	observer.observe(rootEl.value!);
	// The scene reads its colors on resize only: redraw when the theme class flips.
	themeObserver = new MutationObserver(fit);
	for (const el of [document.documentElement, document.body]) {
		themeObserver.observe(el, { attributes: true, attributeFilter: ['class'] });
	}
	frame = requestAnimationFrame(loop);
	void loadPhoto();
	if (props.autofocus) inputEl.value!.focus();
	translatable.value = canTranslate();
	browserOnline.value = navigator.onLine;
	window.addEventListener('online', onOnline);
	window.addEventListener('offline', onOffline);
	speechSupported.value = !!speechCtor();
	await loadGeo();
	geoReady.value = true;
	userGeo.value = (storedUserCity() && findGeoOffline(storedUserCity())) || null;
	try {
		await syncGeo();
	} catch {
		// keep the stored geos
		fetchFailed.value = true;
	}
	// Run the starting query once the geos are in (or the one typed while they loaded).
	if (waitingForGeo && inputEl.value!.value.trim()) {
		waitingForGeo = false;
		machine.input(inputEl.value!.value, true);
		machine.submit();
	} else if (props.query) {
		inputEl.value!.value = props.query;
		machine.input(props.query);
	}
});

onBeforeUnmount(() => {
	sendVote();
	window.removeEventListener('pagehide', sendVote);
	clearInterval(typingTimer);
	window.removeEventListener('online', onOnline);
	window.removeEventListener('offline', onOffline);
	speech?.stop();
	cancelAnimationFrame(frame);
	observer?.disconnect();
	cancelFit?.();
	themeObserver?.disconnect();
	machine.stop();
});
</script>
