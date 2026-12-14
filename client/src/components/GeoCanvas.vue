<template>
	<section class="geo-merge" aria-label="Geo canvas">
		<div
			ref="rootEl"
			class="geo-canvas"
			:class="{ 'panel-open': panel }"
			@click="onClick"
			@mousemove="onMove"
		>
			<canvas ref="canvasEl" class="geo-canvas-stage" aria-hidden="true"></canvas>
			<label class="geo-canvas-input">
				<span class="sr-only">Geo query: type a place and what you want to know, Enter to run</span>
				<input
					ref="inputEl"
					type="text"
					autocomplete="off"
					autocapitalize="off"
					spellcheck="false"
					@input="onInput"
					@keydown.enter.prevent="machine.submit()"
					@keydown.esc="closePanel"
					@focus="warmNlp"
				/>
			</label>
			<div v-if="translatable" class="geo-canvas-lang">
				<select
					v-model="lang"
					aria-label="Input language"
					@change="machine.input(inputEl!.value, true)"
				>
					<option v-for="l in TRANSLATE_LANGS" :key="l.value" :value="l.value">
						{{ l.label }}
					</option>
				</select>
				<span v-if="translated" aria-live="polite">→ {{ translated }}</span>
			</div>
			<p class="geo-canvas-sync">
				{{ sync }}
				<button type="button" class="geo-canvas-locate" :disabled="locating" @click="useMyLocation">
					{{ userGeo ? `📍 ${geoLabel(userGeo)}` : '📍 Use my location' }}
				</button>
			</p>
			<div
				v-if="parsed && (phase === 'completed' || phase === 'noMatch')"
				class="geo-canvas-rate"
				role="group"
				aria-label="Rate this result"
				@click.stop
			>
				<template v-if="!rated">
					<button type="button" @click="rate('good')">👍 Good</button>
					<button type="button" @click="rate('bad')">👎 Bad</button>
				</template>
				<span v-else aria-live="polite">Thanks</span>
			</div>
			<p class="sr-only" aria-live="polite">{{ STATUS[phase] }} {{ liveText }}</p>
			<ul class="geo-canvas-a11y" aria-label="Keywords and results">
				<li v-for="chip in bench" :key="chip.id">
					<button
						type="button"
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
						<small>{{ panel.geo.type }} · {{ panel.geo.path }}</small>
						<h2 class="f4">{{ geoLabel(panel.geo) }}</h2>
						<p>
							{{ panel.geo.lat.toFixed(4) }}, {{ panel.geo.lng.toFixed(4) }}
							<span v-if="panel.geo.population">
								· pop {{ panel.geo.population.toLocaleString() }}</span
							>
						</p>
					</header>
					<section v-if="panel.chip">
						<h3>Matched by</h3>
						<p>
							“{{ panel.chip.original }}”
							<span v-if="panel.chip.corrected"> → {{ panel.chip.label }}</span>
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
								<small v-if="link.note"> {{ link.note }}</small>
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
	</section>
</template>

<script setup lang="ts">
import { ref, computed, shallowRef, onMounted, onBeforeUnmount } from 'vue';
import Article from './Article.vue';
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
import { parseSchoolQuery, schoolNameWords, type SchoolQuery } from '../../../helpers/schoolSearch';
import { syncPois, findAnchorsOffline, findByCategoryOffline } from '../utils/poiCache';
import { locateUser, storedUserCity } from '../utils/userLocation';
import { poiHref, midpointOf, type PoiQuery } from '../../../helpers/poiSearch';
import type { SchoolRow } from '../../../helpers/schoolSync';
import type { GeoItem } from '../../../helpers/geoQuery';
import { METRICS } from '../../../data/comps/geoCanvasVocab.js';
import {
	benchChips,
	extractQuery,
	geoLabel,
	hasSignal,
	type Chip,
	type Parsed,
} from '../../../helpers/geoCanvas/extract';
import { toFeedbackOutput, type FeedbackRating } from '../../../helpers/geoCanvas/feedback';
import { createQueryMachine, type Phase } from './geoCanvas/queryMachine';
import { tagQuery, warmNlp } from './geoCanvas/nlpClient';
import { TRANSLATE_LANGS, canTranslate, toEnglishQuery } from '../utils/translate';
import {
	buildFilterLinks,
	readField,
	type FilterLink,
} from '../../../helpers/geoCanvas/filterLinks';
import { geoPrior, rememberPick } from './geoCanvas/learn';
import { tokenStats, type TokenStats } from './geoCanvas/tokens';
import {
	createScene,
	STATUS,
	type Scene,
	type ResultInput,
	type GeoNodeInput,
	type LinkNodeInput,
} from './geoCanvas/scene';
import type {
	GeoCanvasModel,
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
const sync = ref('Loading offline geo data…');
/** The user's city ("Use my location"): the place of a query that names none. */
const userGeo = ref<GeoItem | null>(null);
const locating = ref(false);

/** Locate on click, then sync that state's schools and anchors so nearby search works offline. */
async function useMyLocation() {
	locating.value = true;
	try {
		const near = await locateUser(geoIndexOffline());
		if (!near) {
			sync.value = 'Location is outside our map';
			return;
		}
		userGeo.value = near.city;
		await Promise.allSettled([syncSchools([near.state]), syncPois([near.state])]);
	} catch {
		sync.value = 'Location not shared';
	} finally {
		locating.value = false;
	}
}
/** Set after mount so SSR markup stays the same. */
const translatable = ref(false);
const lang = ref('auto');
const translated = ref('');
const parsed = shallowRef<Parsed | null>(null);
const matches = shallowRef<Match[]>([]);
/** Schools of the matched places (or found by name) for the school words of the query. */
const schools = shallowRef<SchoolRow[]>([]);
/** School rows as no-photo cards: rating circle, level, district. */
const schoolCards = computed(() =>
	schools.value.map((s) => mapSchoolToArticle(s, schoolFilter.value)),
);
/** Query of the root filter link ("rent"): school links search homes with it. */
const schoolFilter = ref('');
const SCHOOLS_SHOWN = 5;
/** Schools drawn as link nodes per place on the canvas. */
const SCHOOL_NODES = SCHOOLS_SHOWN;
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
/** POI link nodes per place: a workplace or the nearest places of a kind. */
const POI_NODES = 3;
/** Category search area around a place center; each pick then links homes within its radius. */
const CATEGORY_MILES = 10;
/** The clicked node the detail panel floats next to (canvas px); null = docked panel. */
const anchor = ref<{ x: number; y: number; flip: boolean } | null>(null);

function anchorTo(id: string) {
	const at = scene.value?.nodeAt(id);
	const width = canvasEl.value?.clientWidth || 0;
	anchor.value = at ? { ...at, flip: at.x > width / 2 } : null;
}
let frame = 0;
let observer: ResizeObserver | undefined;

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
const liveText = computed(() => {
	if (phase.value === 'completed') {
		const s = stats.value;
		const saved = s ? `, about ${s.saved} of ${s.rawTokens} tokens saved` : '';
		return `${matches.value.length} places matched: ${matches.value.map((m) => geoLabel(m.geo)).join(', ')}${saved}`;
	}
	return parsed.value && phase.value !== 'typing'
		? `keywords: ${bench.value.map((c) => c.label).join(', ')}`
		: '';
});
/** Geo path → its named anchor's top POI id: the geo's links carry it as `poi[]`. */
const anchorPoiIds = new Map<string, string>();
function withAnchorPoi(href: string, geoPath: string) {
	const id = anchorPoiIds.get(geoPath);
	return id ? `${href}${href.includes('?') ? '&' : '?'}poi[]=${encodeURIComponent(id)}` : href;
}
const links = computed(() =>
	panel.value && parsed.value
		? buildFilterLinks(parsed.value, panel.value.geo, panel.value.profile).map((l) =>
				l.href ? { ...l, href: withAnchorPoi(l.href, panel.value!.geo.path) } : l,
			)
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

/** Fire and forget: a failed post is silent. */
function rate(rating: FeedbackRating) {
	if (!parsed.value || rated.value) return;
	rated.value = rating;
	const body = {
		rating,
		input: { ...lastInput, lang: lang.value },
		output: toFeedbackOutput(parsed.value),
		page: { ua: matchMedia('(pointer: coarse)').matches ? 'mobile' : 'desktop' },
	};
	fetch('/api/geo-canvas/feedback', {
		method: 'POST',
		headers: { 'Content-Type': 'application/json' },
		body: JSON.stringify(body),
		keepalive: true,
	}).catch(() => {});
}

const machine = createQueryMachine({
	debounceMs: 2000,
	onPhase(next) {
		phase.value = next;
		scene.value?.setPhase(next);
		if (next === 'typing') {
			rated.value = '';
			schools.value = [];
			translated.value = '';
		}
		if (next === 'typing' || next === 'idle') {
			parsed.value = null;
			matches.value = [];
			stats.value = null;
			panel.value = null;
		}
	},
	async run(raw, ctx) {
		ctx.phase('converting');
		const text = translatable.value ? await toEnglishQuery(raw, lang.value) : raw;
		if (ctx.stale()) return;
		if (text !== raw) translated.value = text;
		const tags = await tagQuery(text);
		if (ctx.stale()) return;
		const result = extractQuery(text, tags, geoIndexOffline(), geoPrior);
		const schoolQuery = parseSchoolQuery(text);
		// A named anchor ("I work at Apple") with no place typed: its best site nationwide.
		const anchor = result.chips.find((c) => c.dimension?.poi?.kind === 'anchor' && !c.supersededBy);
		// The employer's site nearest the user: locate first (once per tab); denied → its HQ.
		if (anchor && !hasSignal(result) && !userGeo.value) await useMyLocation();
		if (ctx.stale()) return;
		const anchorGeo =
			anchor && !hasSignal(result)
				? await anchorPlace(anchor.dimension!.poi!.name!, userGeo.value)
				: null;
		if (ctx.stale()) return;
		// "near me" / "my current location" (not negated): search around the user's own location.
		// A named workplace wins ("closer to my work place, I work at Apple").
		const nearMe =
			!anchorGeo &&
			result.chips.some((c) => c.dimension?.derive === 'userLocation' && !c.supersededBy);
		if (nearMe && !hasSignal(result) && !userGeo.value) {
			await useMyLocation();
			if (ctx.stale()) return;
		}
		// No place typed: a school name found in the stored states gives its city as the place,
		// so the canvas and the results show the same school. Otherwise stay silent.
		if (!hasSignal(result)) {
			const name = schoolQuery ? schoolNameWords(text, []) : [];
			if (name.length) await loadSchools();
			if (ctx.stale()) return;
			const school = name.length ? filterSchoolsOffline({ ...schoolQuery, name })[0] : undefined;
			// No school either: the user's located city, when the query asks for something.
			const geo =
				anchorGeo ||
				(!nearMe && school && findGeoOffline(`${school.city} ${school.state}`)) ||
				(benchChips(result).length ? userGeo.value : null);
			if (!geo) {
				ctx.phase('idle');
				return;
			}
			const named = anchorGeo ? anchor : result.chips.find((c) => c.dimension?.type === 'school');
			const at = named ? { start: named.start, end: named.end } : { start: 0, end: text.length };
			result.chips.push({
				id: `place:${anchorGeo ? 'anchor' : school ? 'school' : 'user'}:${at.start}`,
				kind: 'place',
				label: geoLabel(geo),
				original: text.slice(at.start, at.end),
				corrected: false,
				geo,
				...at,
			});
		}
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
		const poiQuery = result.chips.find((c) => c.dimension?.poi)?.dimension?.poi;
		const work = Promise.all([
			schoolQuery && found.length
				? findSchools(text, schoolQuery, found)
				: new Map<string, SchoolRow[]>(),
			Promise.all(found.map((m) => (m.detail ? profileOf(m.geo.path) : null))),
			poiQuery && found.length ? findPois(poiQuery, found) : new Map<string, PoiPick[]>(),
		]);
		if (!(await ctx.wait(parseShown))) return;
		ctx.phase('matching');
		matches.value = found;
		const [schoolsByGeo, profilesOf, poisByGeo] = await work;
		if (ctx.stale()) return;
		nodeEvents.clear();
		// A named anchor (a workplace): its top site rides along on each link of its geo.
		anchorPoiIds.clear();
		if (poiQuery?.kind === 'anchor') {
			for (const [geoId, list] of poisByGeo) if (list[0]) anchorPoiIds.set(geoId, list[0].id);
		}
		schoolNodes.clear();
		const linkNodes: LinkNodeInput[] = [];
		// The first filter link of a geo ("rent", or "all filters") is the root of its nearby list.
		const rootOf = new Map<string, string>();
		schoolFilter.value = '';
		found.forEach((m, i) => {
			if (linkNodes.some((l) => l.geoId === m.geo.path)) return;
			for (const l of buildFilterLinks(result, m.geo, profilesOf[i])) {
				if (!l.href) continue;
				l.href = withAnchorPoi(l.href, m.geo.path);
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
				if (!schoolFilter.value) schoolFilter.value = l.href.split('?')[1] || '';
			}
		});
		// Top schools hang under the root filter link as info nodes: a pick shows the school's article.
		for (const [geoId, list] of schoolsByGeo) {
			for (const s of list.slice(0, SCHOOL_NODES)) {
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
					href: poiHref(p, p.miles),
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
				const href = poiHref({ lat: m.geo.lat, lng: m.geo.lng }, miles);
				addLink(`radius:${m.geo.path}`, m.geo, 'radius', radius!.label, href);
			}
		}
		const midway = result.chips.some((c) => c.dimension?.type === 'midpoint' && !c.supersededBy);
		if (midway && found.length >= 2) {
			const [a, b] = found;
			const mid = midpointOf(a.geo, b.geo);
			const r = miles ?? mid.miles;
			const id = `midpoint:${a.geo.path}:${b.geo.path}`;
			addLink(id, a.geo, 'midpoint', `Midpoint · ${r} mi`, poiHref(mid, r));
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

/** Sync the matched states' schools, then recommend the best schools of each place. */
async function findSchools(text: string, q: SchoolQuery, found: Match[]) {
	try {
		await syncSchools([...new Set(found.map((m) => m.geo.state))]);
	} catch {
		// offline: search what is stored
	}
	const name = schoolNameWords(
		text,
		// A place taken from a school name keeps those words for the name lookup.
		found.filter((m) => !/^place:(school|user):/.test(m.chip.id)).map((m) => m.chip.original),
	);
	const search = (query: SchoolQuery) =>
		new Map(found.map((m) => [m.geo.path, searchSchoolsOffline(m.geo, query, SCHOOLS_SHOWN)]));
	// Leftover words may be a school name; drop them when nothing matches.
	let byGeo = name.length ? search({ ...q, name }) : new Map<string, SchoolRow[]>();
	if (![...byGeo.values()].some((list) => list.length)) byGeo = search(q);
	const seen = new Map<string, SchoolRow>();
	for (const list of byGeo.values()) for (const s of list) seen.set(s.id, s);
	schools.value = [...seen.values()].slice(0, SCHOOLS_SHOWN);
	return byGeo;
}

/**
 * City of a named anchor's site (`/api/poi/anchor`) for a query that names no place: the site
 * nearest the user's city when located ("I work at NVIDIA" in Texas → its Austin office), else HQ.
 */
async function anchorPlace(name: string, near: GeoItem | null): Promise<GeoItem | null> {
	const query = new URLSearchParams({ name });
	if (near) {
		query.set('lat', near.lat.toFixed(3));
		query.set('lng', near.lng.toFixed(3));
	}
	const data = await fetch(`/api/poi/anchor?${query}`)
		.then((r) => (r.ok ? r.json() : null))
		.catch(() => null);
	const row = data?.rows?.[0];
	return row ? findGeoOffline(`${row.city} ${row.state}`) || null : null;
}

type PoiPick = { id: string; name: string; lat: number; lng: number; miles: number };

/**
 * POIs per matched place from the stored packs (the states sync first): a named anchor (else a
 * school of that name: "like Harker"), or the places of a kind around the place center. Kinds
 * the pack does not carry (cafes, parks) give none.
 */
async function findPois(q: PoiQuery, found: Match[]) {
	const pick = (id: string, name: string, lat: unknown, lng: unknown): PoiPick => ({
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
	const schools = q.kind === 'anchor' ? syncSchools(states).catch(() => {}) : null;
	await syncPois(states).catch(() => {});
	for (const m of found) {
		let rows: { id: string; name: string; lat: string; lng: string }[] =
			q.kind === 'anchor'
				? findAnchorsOffline(q.name!, m.geo.state, m.geo, POI_NODES)
				: findByCategoryOffline(q.categoryIds, m.geo.state, m.geo, CATEGORY_MILES, POI_NODES);
		if (!rows.length && schools) {
			await schools;
			rows = filterSchoolsOffline({ name: q.name!.split(' ') }, m.geo.state)
				.slice(0, POI_NODES)
				.map((r) => ({ ...r, id: `school:${r.id}` }));
		}
		byGeo.set(
			m.geo.path,
			rows.map((r) => pick(r.id, r.name, r.lat, r.lng)),
		);
	}
	return byGeo;
}

function onInput() {
	machine.input(inputEl.value!.value);
}

function profileOf(path: string) {
	if (!profiles.has(path)) {
		profiles.set(
			path,
			fetch(`/api/geo/profile/${path}`)
				.then((r) => (r.ok ? r.json() : null))
				.catch(() => null),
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
let drawnAt = 0;
function loop(now: number) {
	frame = requestAnimationFrame(loop);
	const input = inputEl.value!;
	scene.value!.setRaw(input.value, input.selectionStart ?? 0, input.selectionEnd ?? 0, now);
	if (now - drawnAt < (scene.value!.busy(now) ? BUSY_MS : IDLE_MS)) return;
	drawnAt = now;
	scene.value!.draw(now);
}

onMounted(async () => {
	const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
	scene.value = createScene(canvasEl.value!, reduced);
	const fit = () => scene.value!.resize(rootEl.value!.clientWidth, rootEl.value!.clientHeight);
	fit();
	observer = new ResizeObserver(fit);
	observer.observe(rootEl.value!);
	frame = requestAnimationFrame(loop);
	if (props.autofocus) inputEl.value!.focus();
	translatable.value = canTranslate();
	const stored = await loadGeo();
	if (stored) sync.value = `${stored.toLocaleString()} geos offline`;
	userGeo.value = (storedUserCity() && findGeoOffline(storedUserCity())) || null;
	try {
		const total = await syncGeo((done, all) => (sync.value = `Syncing states ${done}/${all}…`));
		sync.value = `${total.toLocaleString()} geos offline`;
	} catch {
		sync.value = stored
			? `${stored.toLocaleString()} geos offline (sync failed)`
			: 'Offline data unavailable';
	}
	// Run the starting query once the geos are in.
	if (props.query) {
		inputEl.value!.value = props.query;
		machine.input(props.query);
	}
});

onBeforeUnmount(() => {
	cancelAnimationFrame(frame);
	observer?.disconnect();
	machine.stop();
});
</script>
