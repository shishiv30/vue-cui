<template>
	<main id="main" role="main" class="geo-merge">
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
			<p class="geo-canvas-sync">{{ sync }}</p>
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
				:class="{ open: panel || schoolPanel }"
				aria-label="Geo detail"
				@click.stop
			>
				<template v-if="schoolPanel">
					<button type="button" class="geo-canvas-close" aria-label="Close" @click="closePanel">
						✕
					</button>
					<Article :model="mapSchoolToArticle(schoolPanel)" />
				</template>
				<template v-else-if="panel">
					<button type="button" class="geo-canvas-close" aria-label="Close" @click="closePanel">
						✕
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
								<a v-if="link.href" :href="link.href">{{ link.label }}</a>
								<span v-else>{{ link.label }}</span>
								<small v-if="link.note"> {{ link.note }}</small>
							</li>
						</ul>
					</section>
				</template>
			</aside>
		</div>
		<section
			class="geo-results"
			:class="{ empty: !groups.length && !schools.length }"
			aria-label="Geo results"
		>
			<p v-if="!groups.length && !schools.length" class="geo-results-hint">
				Type a place and what you want; matching geos show here.
			</p>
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
	</main>
</template>

<script setup lang="ts">
import { ref, computed, shallowRef, onMounted, onBeforeUnmount } from 'vue';
import Article from '../components/Article.vue';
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
	schoolHref,
	schoolNameWords,
	type SchoolQuery,
} from '../../../helpers/schoolSearch';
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
import { createQueryMachine, type Phase } from '../components/geoCanvas/queryMachine';
import { tagQuery, warmNlp } from '../components/geoCanvas/nlpClient';
import { TRANSLATE_LANGS, canTranslate, toEnglishQuery } from '../utils/translate';
import { buildFilterLinks, readField } from '../../../helpers/geoCanvas/filterLinks';
import { geoPrior, rememberPick } from '../components/geoCanvas/learn';
import { tokenStats, type TokenStats } from '../components/geoCanvas/tokens';
import {
	createScene,
	STATUS,
	type Scene,
	type ResultInput,
	type GeoNodeInput,
	type LinkNodeInput,
} from '../components/geoCanvas/scene';

type Match = { chip: Chip; geo: GeoItem; parents: GeoItem[]; detail: boolean };
type Panel = { geo: GeoItem; chip?: Chip; profile?: any; loading: boolean; focus?: string };

const rootEl = ref<HTMLElement>();
const canvasEl = ref<HTMLCanvasElement>();
const inputEl = ref<HTMLInputElement>();
const scene = shallowRef<Scene>();
const phase = ref<Phase>('idle');
const sync = ref('Loading offline geo data…');
/** Set after mount so SSR markup stays the same. */
const translatable = ref(false);
const lang = ref('auto');
const translated = ref('');
const parsed = shallowRef<Parsed | null>(null);
const matches = shallowRef<Match[]>([]);
/** Schools of the matched places (or found by name) for the school words of the query. */
const schools = shallowRef<SchoolRow[]>([]);
/** School rows as no-photo cards: rating circle, level, district. */
const schoolCards = computed(() => schools.value.map(mapSchoolToArticle));
const SCHOOLS_SHOWN = 8;
/** Schools drawn as link nodes per place on the canvas. */
const SCHOOL_NODES = 3;
const panel = ref<Panel | null>(null);
/** The school picked in the list; its article shows in the side panel. */
const schoolPanel = ref<SchoolRow | null>(null);
const stats = ref<TokenStats | null>(null);
const profiles = new Map<string, Promise<any>>();
/** Link node id → listing href. */
const linkHrefs = new Map<string, string>();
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

const machine = createQueryMachine({
	debounceMs: 2000,
	onPhase(next) {
		phase.value = next;
		scene.value?.setPhase(next);
		if (next === 'typing') {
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
		// No confident place yet: stay silent (no bench, graph or bubble) until one is typed.
		// A school name alone still searches the states already stored offline.
		if (!hasSignal(result)) {
			ctx.phase('idle');
			const name = schoolQuery ? schoolNameWords(text, []) : [];
			if (name.length) {
				await loadSchools();
				if (!ctx.stale())
					schools.value = filterSchoolsOffline({ ...schoolQuery, name }).slice(0, SCHOOLS_SHOWN);
			}
			return;
		}
		parsed.value = result;
		const chips = benchChips(result);
		if (!(await ctx.wait(scene.value!.setParsed(chips, performance.now())))) return;
		ctx.phase('matching');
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
		matches.value = found;
		// In parallel: recommended schools per place (the state syncs first; only changed states
		// download) and the profiles for filtered listing links (median for budget / luxury).
		const [schoolsByGeo, profilesOf] = await Promise.all([
			schoolQuery && found.length
				? findSchools(text, schoolQuery, found)
				: new Map<string, SchoolRow[]>(),
			Promise.all(found.map((m) => (m.detail ? profileOf(m.geo.path) : null))),
		]);
		if (ctx.stale()) return;
		linkHrefs.clear();
		const linkNodes: LinkNodeInput[] = [];
		found.forEach((m, i) => {
			if (linkNodes.some((l) => l.geoId === m.geo.path)) return;
			for (const l of buildFilterLinks(result, m.geo, profilesOf[i])) {
				if (!l.href) continue;
				const id = `link:${m.geo.path}:${l.id}`;
				linkHrefs.set(id, l.href);
				linkNodes.push({ id, geoId: m.geo.path, label: l.label.split(' · ').slice(1).join(' · ') });
			}
		});
		// Same link nodes for the top schools: a pick searches homes by the school's id.
		for (const [geoId, list] of schoolsByGeo) {
			for (const s of list.slice(0, SCHOOL_NODES)) {
				const href = schoolHref(s);
				if (!href) continue;
				const id = `school:${geoId}:${s.id}`;
				linkHrefs.set(id, href);
				linkNodes.push({ id, geoId, label: s.rating ? `${s.name} · ${s.rating}/10` : s.name });
			}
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
		ctx.phase(found.length ? 'completed' : 'noMatch');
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
		found.map((m) => m.chip.original),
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
	panel.value = { geo, chip, loading: withProfile, focus };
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
	if (m) openPanel(m.geo, chip?.kind === 'place' ? chip : m.chip, chipId);
}

/** A school in the list: its school article in the side panel, not a page link. */
function openSchool(school: SchoolRow) {
	panel.value = null;
	schoolPanel.value = school;
}

function closePanel() {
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
	if (hit?.type === 'node' && linkHrefs.has(hit.id)) {
		window.open(linkHrefs.get(hit.id), '_blank', 'noopener');
		return;
	}
	if (hit?.type === 'node') {
		const m = matches.value.find((x) => x.geo.path === hit.id);
		const geo = m?.geo || matches.value.flatMap((x) => x.parents).find((g) => g.path === hit.id);
		scene.value?.select(hit.id);
		if (geo) return openPanel(geo, m?.chip);
		return;
	}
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
	inputEl.value!.focus();
	translatable.value = canTranslate();
	const stored = await loadGeo();
	if (stored) sync.value = `${stored.toLocaleString()} geos offline`;
	try {
		const total = await syncGeo((done, all) => (sync.value = `Syncing states ${done}/${all}…`));
		sync.value = `${total.toLocaleString()} geos offline`;
	} catch {
		sync.value = stored
			? `${stored.toLocaleString()} geos offline (sync failed)`
			: 'Offline data unavailable';
	}
});

onBeforeUnmount(() => {
	cancelAnimationFrame(frame);
	observer?.disconnect();
	machine.stop();
});
</script>
