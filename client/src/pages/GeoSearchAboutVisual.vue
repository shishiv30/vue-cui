<template>
	<!-- Demo, Tech and Q&A are readable text, so their picture is HTML. -->
	<figure v-if="slide.id === 'demo' && slide.example" class="geo-vis geo-vis-demo">
		<p class="geo-vis-box fx-in t0">
			<span class="geo-vis-type">{{ slide.example.input }}</span>
		</p>
		<p class="geo-vis-down fx-in t10" aria-hidden="true">↓</p>
		<p class="geo-vis-box geo-vis-result fx-pop t11">
			<code>{{ slide.example.output }}</code>
		</p>
	</figure>

	<figure v-else-if="slide.id === 'qa'" class="geo-vis geo-vis-qa">
		<dl>
			<div v-for="(row, i) in slide.qa" :key="row.q" class="geo-vis-box fx-in" :class="`t${i * 3}`">
				<dt>{{ row.q }}</dt>
				<dd class="fx-in" :class="`t${i * 3 + 1}`">{{ row.a }}</dd>
			</div>
		</dl>
	</figure>

	<figure v-else-if="slide.id === 'tech'" class="geo-vis geo-vis-tech">
		<dl>
			<div
				v-for="(group, i) in tech"
				:key="group.name"
				class="geo-vis-box fx-in"
				:class="`t${i * 2}`"
			>
				<dt>{{ group.name }}</dt>
				<dd>{{ group.text }}</dd>
			</div>
		</dl>
	</figure>

	<!-- Title: ask, understand, show homes. -->
	<figure
		v-else-if="slide.id === 'title'"
		class="geo-vis geo-vis-trio geo-vis-title"
		role="img"
		:aria-label="slide.visual"
	>
		<ol class="geo-trio-phases">
			<li class="one">1. Ask</li>
			<li class="two">2. Understand</li>
			<li class="three">3. Show homes</li>
		</ol>
		<div class="geo-trio">
			<div class="geo-trio-col">
				<strong>You</strong>
				<span class="geo-trio-item keys">keyboard or voice</span>
				<span class="geo-trio-item said">3 bed homes in austin under 500k</span>
				<span class="geo-trio-item result home">⌂ home</span>
				<span class="geo-trio-item result home">⌂ home</span>
			</div>
			<div class="geo-trio-link ask"><span>→</span></div>
			<div class="geo-trio-col browser">
				<strong>Place search</strong>
				<span class="geo-trio-item heard">your words</span>
				<span v-for="chip in chips" :key="chip" class="geo-trio-item chip">{{ chip }}</span>
				<span class="geo-trio-item url">{{ listingLink }}</span>
			</div>
			<div class="geo-trio-link send"><span>→</span><span class="back">←</span></div>
			<div class="geo-trio-col">
				<strong>Property search</strong>
				<span class="geo-trio-item sent">your link</span>
				<span class="geo-trio-item">homes from the property service</span>
			</div>
		</div>
	</figure>

	<!-- Device: sync, then the line is cut, then you and the browser carry on. -->
	<figure
		v-else-if="slide.id === 'device'"
		class="geo-vis geo-vis-trio geo-vis-device"
		role="img"
		:aria-label="slide.visual"
	>
		<ol class="geo-trio-phases">
			<li class="one">1. Sync</li>
			<li class="two">2. Offline</li>
			<li class="three">3. Keep going</li>
		</ol>
		<div class="geo-trio">
			<div class="geo-trio-col">
				<strong>You</strong>
				<span class="geo-trio-item keys">keyboard</span>
				<span class="geo-trio-item mic">microphone</span>
				<span class="geo-trio-item result">result</span>
			</div>
			<div class="geo-trio-link loop">
				<span>→</span>
				<span>←</span>
			</div>
			<div class="geo-trio-col browser">
				<strong>Your browser</strong>
				<span class="geo-trio-item work">CPU</span>
				<span class="geo-trio-item work">memory</span>
				<span class="geo-trio-item disk">
					disk (IndexedDB)
					<span class="geo-trio-pack places">places</span>
					<span class="geo-trio-pack states">schools, spots</span>
				</span>
			</div>
			<div class="geo-trio-link net">
				<span class="wire">←</span>
				<span class="cut">✕</span>
			</div>
			<div class="geo-trio-col server">
				<strong>Static server</strong>
				<span class="geo-trio-item">data packs</span>
				<span class="geo-trio-item">web API</span>
			</div>
		</div>
	</figure>

	<figure
		v-else
		class="geo-vis"
		:class="`geo-vis-${slide.id}`"
		role="img"
		:aria-label="slide.visual"
	>
		<!-- Steps: one vocabulary of shapes, each appearing after its cause. -->
		<svg v-if="diagram" :viewBox="`0 0 640 ${diagram.height}`" aria-hidden="true">
			<path
				v-for="edge in diagram.edges"
				:key="edge.d"
				class="line fx-draw"
				:class="`t${edge.t}`"
				pathLength="1"
				:d="edge.d"
			/>
			<g
				v-for="node in diagram.nodes"
				:key="`${node.label}${node.x}${node.y}`"
				:class="[node.out ? 'fx-dim' : 'fx-pop', `t${node.t}`]"
			>
				<path
					v-if="node.kind === 'metric'"
					class="card metric"
					:d="`M${node.x + 20} ${node.y} h${node.w - 40} l20 28 l-20 28 h${40 - node.w} l-20 -28 Z`"
				/>
				<rect
					v-else
					class="card"
					:class="node.kind"
					:x="node.x"
					:y="node.y"
					:width="node.w"
					height="56"
					:rx="node.kind && SQUARE.includes(node.kind) ? 6 : 28"
				/>
				<text :x="node.x + node.w / 2" :y="node.y + 36">
					{{ node.kind ? `${GLYPHS[node.kind] || ''}${node.label}` : node.label }}
				</text>
				<path
					v-if="node.out"
					class="line fx-draw"
					:class="`t${node.t}`"
					pathLength="1"
					:d="`M${node.x + 14} ${node.y + 28} h${node.w - 28}`"
				/>
			</g>
		</svg>

		<!-- Benefits: three pillars rise in reading order. -->
		<svg v-else viewBox="0 0 640 280" aria-hidden="true">
			<path class="track" d="M12 264 H628" />
			<g v-for="(pillar, i) in pillars" :key="pillar.name" class="fx-rise" :class="`t${i * 4}`">
				<rect class="card" :x="20 + i * 207" y="20" width="186" height="236" rx="18" />
				<path
					class="line fx-draw"
					:class="`t${i * 4 + 2}`"
					pathLength="1"
					:transform="`translate(${113 + i * 207} 90)`"
					:d="pillar.icon"
				/>
				<text :x="113 + i * 207" y="180">{{ pillar.name }}</text>
				<text class="muted" :x="113 + i * 207" y="216">{{ pillar.more }}</text>
			</g>
		</svg>
	</figure>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import type { AboutSlide } from './geoSearchAbout';

const props = defineProps<{ slide: AboutSlide }>();

const chips = ['Austin, TX', '3+ beds', 'up to $500K'];
const listingLink = '/property/tx/austin?price=_500000&bed=3_';

type Kind = 'keyword' | 'place' | 'filter' | 'metric' | 'winner' | 'link';
type Node = {
	x: number;
	y: number;
	w: number;
	label: string;
	kind?: Kind;
	/** Delay step. */
	t: number;
	/** Dropped or beaten: greyed and struck. */
	out?: boolean;
};
type Diagram = { height: number; nodes: Node[]; edges: { d: string; t: number }[] };

// One shape and colour per concept on every slide; the glyphs match the canvas.
const GLYPHS: Partial<Record<Kind, string>> = {
	place: '◉ ',
	filter: '◆ ',
	metric: '▲ ',
	winner: '★ ',
	link: '↗ ',
};
const SQUARE: Kind[] = ['filter', 'link'];

const DIAGRAMS: Record<string, Diagram> = {
	flow: {
		height: 320,
		nodes: [
			{ x: 8, y: 92, w: 130, label: 'input', t: 0 },
			{ x: 180, y: 92, w: 150, label: 'keyword', kind: 'keyword', t: 3 },
			{ x: 390, y: 12, w: 160, label: 'place', kind: 'place', t: 6 },
			{ x: 390, y: 92, w: 160, label: 'filter', kind: 'filter', t: 7 },
			{ x: 390, y: 172, w: 160, label: 'metric', kind: 'metric', t: 8 },
			{ x: 390, y: 256, w: 160, label: 'winner', kind: 'winner', t: 12 },
			{ x: 180, y: 256, w: 150, label: 'link', kind: 'link', t: 15 },
		],
		edges: [
			{ d: 'M140 120 H176', t: 2 },
			{ d: 'M332 120 H358 V40 H386', t: 5 },
			{ d: 'M332 120 H386', t: 5 },
			{ d: 'M332 120 H358 V200 H386', t: 5 },
			{ d: 'M552 40 H600 V284 H554', t: 10 },
			{ d: 'M552 120 H600', t: 10 },
			{ d: 'M552 200 H600', t: 10 },
			{ d: 'M386 284 H334', t: 14 },
		],
	},
	load: {
		height: 300,
		nodes: [
			{ x: 20, y: 12, w: 280, label: 'places: all states', kind: 'place', t: 0 },
			{ x: 340, y: 12, w: 280, label: 'schools, spots: state', t: 2 },
			{ x: 170, y: 120, w: 300, label: 'check for updates', t: 5 },
			{ x: 170, y: 230, w: 300, label: 'saved on device', t: 9 },
		],
		edges: [
			{ d: 'M160 70 V94 H320 V116', t: 4 },
			{ d: 'M480 70 V94 H320', t: 4 },
			{ d: 'M320 178 V226', t: 7 },
		],
	},
	input: {
		height: 300,
		nodes: [
			{ x: 12, y: 16, w: 200, label: 'keyboard', t: 0 },
			{ x: 12, y: 116, w: 200, label: 'voice', t: 1 },
			{ x: 12, y: 216, w: 200, label: 'any language', t: 2 },
			{ x: 270, y: 116, w: 290, label: 'what you type or say', t: 5 },
			{ x: 330, y: 222, w: 220, label: 'input sentence', kind: 'keyword', t: 10 },
		],
		edges: [
			{ d: 'M214 44 C250 44 230 144 266 144', t: 4 },
			{ d: 'M214 144 H266', t: 4 },
			{ d: 'M214 244 C250 244 230 144 266 144', t: 4 },
			{ d: 'M440 174 V218', t: 8 },
		],
	},
	bench: {
		height: 300,
		nodes: [
			{ x: 180, y: 8, w: 280, label: 'input sentence', t: 0 },
			{ x: 12, y: 116, w: 190, label: 'extra words', t: 4, out: true },
			{ x: 225, y: 116, w: 190, label: 'extra words', t: 4, out: true },
			{ x: 438, y: 116, w: 190, label: 'keyword', kind: 'keyword', t: 4 },
			{ x: 12, y: 236, w: 190, label: 'place', kind: 'place', t: 8 },
			{ x: 225, y: 236, w: 190, label: 'filter', kind: 'filter', t: 9 },
			{ x: 438, y: 236, w: 190, label: 'metric', kind: 'metric', t: 10 },
		],
		edges: [
			{ d: 'M320 66 V92 H107 V112', t: 2 },
			{ d: 'M320 66 V112', t: 2 },
			{ d: 'M320 92 H533 V112', t: 2 },
			{ d: 'M533 174 V204 H107 V232', t: 7 },
			{ d: 'M320 204 V232', t: 7 },
			{ d: 'M533 204 V232', t: 7 },
		],
	},
	filters: {
		height: 300,
		nodes: [
			{ x: 12, y: 20, w: 200, label: 'keyword', kind: 'keyword', t: 0 },
			{ x: 390, y: 20, w: 238, label: 'word lists', t: 3 },
			{ x: 390, y: 130, w: 238, label: 'allowed filters', t: 6 },
			{ x: 12, y: 130, w: 200, label: 'filter', kind: 'filter', t: 10 },
			{ x: 390, y: 236, w: 238, label: 'not allowed', t: 9, out: true },
		],
		edges: [
			{ d: 'M214 48 H386', t: 2 },
			{ d: 'M509 78 V126', t: 5 },
			{ d: 'M386 158 H216', t: 8 },
			{ d: 'M509 188 V232', t: 8 },
		],
	},
	metric: {
		height: 300,
		nodes: [
			{ x: 12, y: 16, w: 190, label: 'keyword', kind: 'keyword', t: 0 },
			{ x: 234, y: 16, w: 180, label: 'metric', kind: 'metric', t: 3 },
			{ x: 448, y: 16, w: 180, label: 'place facts', t: 6 },
			{ x: 448, y: 116, w: 180, label: 'shown first', t: 9 },
			{ x: 12, y: 216, w: 190, label: 'high / low', t: 11 },
			{ x: 234, y: 216, w: 180, label: 'home value', kind: 'metric', t: 12 },
			{ x: 448, y: 216, w: 180, label: 'price filter', kind: 'filter', t: 15 },
		],
		edges: [
			{ d: 'M204 44 H230', t: 2 },
			{ d: 'M416 44 H444', t: 5 },
			{ d: 'M538 74 V112', t: 8 },
			{ d: 'M204 244 H230', t: 13 },
			{ d: 'M416 244 H444', t: 14 },
		],
	},
	kind: {
		height: 300,
		nodes: [
			{ x: 12, y: 16, w: 200, label: 'place keyword', kind: 'keyword', t: 0 },
			{ x: 12, y: 122, w: 200, label: 'clue words', t: 2 },
			{ x: 390, y: 8, w: 238, label: 'workplace', kind: 'place', t: 6 },
			{ x: 390, y: 82, w: 238, label: 'school', kind: 'place', t: 7 },
			{ x: 390, y: 156, w: 238, label: 'local spot', kind: 'place', t: 8 },
			{ x: 390, y: 230, w: 238, label: 'city or zip', kind: 'place', t: 9 },
		],
		edges: [
			{ d: 'M112 74 V118', t: 1 },
			{ d: 'M214 150 H300 V36 H386', t: 4 },
			{ d: 'M300 110 H386', t: 4 },
			{ d: 'M300 150 V184 H386', t: 4 },
			{ d: 'M300 184 V258 H386', t: 4 },
		],
	},
	find: {
		height: 320,
		nodes: [
			{ x: 12, y: 16, w: 190, label: 'place keyword', kind: 'keyword', t: 0 },
			{ x: 234, y: 16, w: 180, label: 'name list', t: 3 },
			{ x: 448, y: 16, w: 180, label: 'place', kind: 'place', t: 6 },
			{ x: 448, y: 126, w: 180, label: 'bigger area', kind: 'place', t: 9 },
			{ x: 12, y: 244, w: 190, label: 'ask', t: 12 },
			{ x: 225, y: 244, w: 190, label: 'your city', t: 13 },
			{ x: 438, y: 244, w: 190, label: 'no search', t: 14, out: true },
		],
		edges: [
			{ d: 'M204 44 H230', t: 2 },
			{ d: 'M416 44 H444', t: 5 },
			{ d: 'M538 74 V122', t: 8 },
			{ d: 'M324 74 V214 H107 V240', t: 11 },
			{ d: 'M320 214 V240', t: 11 },
			{ d: 'M324 214 H533 V240', t: 11 },
		],
	},
	winner: {
		height: 300,
		nodes: [
			{ x: 30, y: 12, w: 240, label: 'place', kind: 'place', t: 0, out: true },
			{ x: 370, y: 12, w: 240, label: 'place', kind: 'place', t: 1 },
			{ x: 220, y: 112, w: 200, label: 'conflict', t: 3 },
			{ x: 40, y: 212, w: 240, label: 'wishes, then order', t: 6 },
			{ x: 380, y: 212, w: 220, label: 'winner', kind: 'winner', t: 10 },
		],
		edges: [
			{ d: 'M150 70 V140 H216', t: 2 },
			{ d: 'M490 70 V140 H424', t: 2 },
			{ d: 'M320 170 V192 H160 V208', t: 5 },
			{ d: 'M282 240 H376', t: 9 },
		],
	},
	link: {
		height: 260,
		nodes: [
			{ x: 12, y: 16, w: 180, label: 'winner', kind: 'winner', t: 0 },
			{ x: 228, y: 16, w: 190, label: 'place path', kind: 'place', t: 3 },
			{ x: 450, y: 16, w: 178, label: 'filters', kind: 'filter', t: 3 },
			{ x: 150, y: 112, w: 340, label: 'place + filters', t: 7 },
			{ x: 220, y: 198, w: 200, label: 'link', kind: 'link', t: 11 },
		],
		edges: [
			{ d: 'M194 44 H224', t: 2 },
			{ d: 'M323 74 V108', t: 5 },
			{ d: 'M539 74 V92 H323', t: 5 },
			{ d: 'M320 170 V194', t: 9 },
		],
	},
	learn: {
		height: 300,
		nodes: [
			{ x: 12, y: 16, w: 170, label: 'vote', t: 0 },
			{ x: 235, y: 16, w: 170, label: 'save', t: 3 },
			{ x: 458, y: 16, w: 170, label: 'review', t: 6 },
			{ x: 458, y: 120, w: 170, label: 'fix words', t: 9 },
			{ x: 235, y: 120, w: 170, label: 'score', t: 12 },
			{ x: 12, y: 236, w: 170, label: 'click', t: 14 },
			{ x: 235, y: 236, w: 170, label: 'count', t: 16 },
			{ x: 458, y: 236, w: 170, label: 'moves up', kind: 'winner', t: 18 },
		],
		edges: [
			{ d: 'M184 44 H231', t: 2 },
			{ d: 'M407 44 H454', t: 5 },
			{ d: 'M543 74 V116', t: 8 },
			{ d: 'M456 148 H409', t: 11 },
			{ d: 'M233 148 H97 V76', t: 13 },
			{ d: 'M184 264 H231', t: 15 },
			{ d: 'M407 264 H454', t: 17 },
		],
	},
};
const diagram = computed(() => DIAGRAMS[props.slide.id]);
const pillars = [
	{
		name: 'No AI fees',
		more: 'your device',
		icon: 'M-34 0 a34 34 0 1 0 68 0 a34 34 0 1 0 -68 0 M-24 24 L24 -24',
	},
	{
		name: 'Fixed words',
		more: 'allowed only',
		icon: 'M-30 -4 H30 V34 H-30 Z M-18 -4 V-16 a18 18 0 0 1 36 0 V-4',
	},
	{
		name: 'Learns',
		more: 'user votes',
		icon: 'M30 -6 a31 31 0 1 0 -4 24 M32 -30 V-6 H8',
	},
];
const tech = [
	{ name: 'Input', text: 'Web Speech API, Translator, LanguageDetector, Geolocation' },
	{
		name: 'Language',
		text: 'winkNLP (eng-lite model, Web Worker), word lists and patterns, typo fixing',
	},
	{
		name: 'Data',
		text: 'IndexedDB (localforage) state data files with versions, localStorage, sessionStorage. NCES schools, Overture local spots, curated employers, US city, county, zip and neighborhood CSVs',
	},
	{ name: 'App', text: 'Vue 3 with SSR, TypeScript, Vite, Express, Canvas animation' },
	{ name: 'Offline', text: 'Service Worker (Workbox), production builds' },
	{ name: 'Quality', text: 'Feedback log, replay script, place test set' },
];
</script>
