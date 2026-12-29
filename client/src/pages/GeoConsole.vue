<template>
	<main id="main" role="main" class="admin" :class="{ down: store.wsState === 'down' }">
		<form v-if="!authed" class="admin-login" @submit.prevent="login">
			<h1 class="f4">Geo console</h1>
			<div class="input">
				<input v-model="token" type="password" autocomplete="current-password" aria-label="Token" />
			</div>
			<button type="submit" class="btn">Log in</button>
			<p v-if="error" class="admin-error" role="alert">{{ error }}</p>
		</form>
		<div v-else class="admin-body">
			<header class="admin-bar">
				<h1 class="f4 admin-title">Geo console</h1>
				<div class="admin-status" :class="store.wsState" role="status">
					<span class="admin-state">{{
						store.wsState === 'down' ? 'Reconnecting...' : store.wsState
					}}</span>
					<span>pending {{ store.pending }}</span>
					<span>next flush {{ countdown }}</span>
					<span v-if="store.engine">engine {{ store.engine }}</span>
				</div>
				<Radio
					v-model="tab"
					class="admin-tabs"
					:data="TABS"
					group-class="group-btn default small"
				/>
			</header>
			<section v-if="tab === 'tests'" class="admin-tests" aria-label="Test results">
				<p v-if="!tests.runAt" class="admin-empty">
					No test round yet. Run <code>npm run test:geo-report</code>.
				</p>
				<template v-else>
					<p class="admin-tests-sum" :class="{ bad: tests.failed }">
						Last round {{ tests.runAt.slice(0, 16).replace('T', ' ') }}:
						{{ tests.total - tests.failed }}/{{ tests.total }} passed
					</p>
					<div class="admin-thead admin-tests-head" aria-hidden="true">
						<span>Result</span>
						<span>Test</span>
						<span class="admin-col-time">Created</span>
					</div>
					<ul class="admin-rows">
						<li
							v-for="t in testRows"
							:key="t.key"
							class="admin-row admin-test"
							:class="t.passed ? 'good' : 'bad'"
						>
							<details class="admin-item">
								<summary class="admin-head">
									<span class="admin-pill" :class="t.passed ? 'good' : 'bad'">{{
										t.passed ? 'pass' : 'fail'
									}}</span>
									<span class="admin-query" :title="t.name">{{ t.name }}</span>
									<span class="admin-col-time">{{ dateToString(t.createdAt, DATE_FORMAT) }}</span>
								</summary>
								<pre class="admin-out"
									>{{ t.file }} · {{ t.ms }}ms{{ t.error ? `\n${t.error}` : '' }}</pre>
							</details>
						</li>
					</ul>
				</template>
			</section>
			<aside v-show="tab === 'feedback'" class="admin-overview" aria-label="Summary and charts">
				<div class="admin-kpis">
					<div class="admin-kpi" :class="{ changed: changed.total }">
						<span>Total</span><strong>{{ loading ? '-' : stats.total }}</strong>
					</div>
					<div class="admin-kpi" :class="{ changed: changed.good }">
						<span>Good</span><strong>{{ loading ? '-' : stats.good }}</strong>
					</div>
					<div class="admin-kpi bad" :class="{ changed: changed.bad }">
						<span>Bad</span><strong>{{ loading ? '-' : stats.bad }}</strong>
					</div>
					<div class="admin-kpi" :class="{ changed: changed.flipped }">
						<span>Admin flipped</span><strong>{{ loading ? '-' : stats.flipped }}</strong>
					</div>
					<div
						class="admin-kpi"
						:class="{ warn: stats.falseRate > FALSE_WARN_PERCENT, changed: changed.falseRate }"
					>
						<span>False reports</span><strong>{{ loading ? '-' : `${stats.falseRate}%` }}</strong>
					</div>
				</div>
				<details class="admin-charts">
					<summary>Charts</summary>
					<div class="admin-charts-grid">
						<Chart :model="lineModel" />
						<Donut :model="donutModel" />
					</div>
				</details>
			</aside>
			<section v-show="tab === 'feedback'" class="admin-feed" aria-label="Records">
				<div class="admin-filters">
					<Select v-model="dayModel" class="admin-day" :data="dayOptions" label="Day" />
					<Radio v-model="rating" :data="RATINGS" label="Rating" group-class="group-btn default" />
					<div class="input admin-search">
						<input v-model="search" type="search" placeholder="Search query" aria-label="Search" />
					</div>
				</div>
				<button v-if="unseen" type="button" class="btn small major admin-notice" @click="showNew">
					{{ unseen }} new
				</button>
				<p v-if="loadFailed" class="admin-failed" role="alert">
					Could not load records.
					<button type="button" class="btn small" @click="loadDay(store.day)">Retry</button>
				</p>
				<ul v-if="loading" class="admin-rows" aria-busy="true">
					<li v-for="n in 5" :key="n" class="admin-row loading"></li>
				</ul>
				<p v-else-if="!filtered.length && !loadFailed" class="admin-empty">
					No records for these filters
					<button type="button" class="btn small" @click="clearFilters">Clear filters</button>
				</p>
				<template v-else>
					<div class="admin-thead" aria-hidden="true">
						<span>Rating</span>
						<span>Input</span>
						<span class="admin-col-time">Time</span>
						<span></span>
					</div>
					<ul class="admin-rows">
						<li
							v-for="r in visible"
							:key="r.id"
							class="admin-row"
							:class="[
								r.rating,
								{
									flipped: r.labeledBy === 'admin',
									resolved: r.resolved,
									wontfix: r.wontfix,
									new: fresh.has(r.id),
								},
							]"
						>
							<details class="admin-item">
								<summary class="admin-head">
									<span class="admin-pill" :class="r.rating">{{ r.rating }}</span>
									<span class="admin-query" :title="inputText(r)">
										<span v-if="r.resolved" class="admin-pill admin-tag">resolved</span>
										<span v-else-if="r.wontfix" class="admin-pill admin-tag">won't fix</span>
										<span v-else-if="r.labeledBy === 'admin'" class="admin-pill admin-tag"
											>admin</span
										>
										<span class="admin-input">{{ inputText(r) }}</span>
										<button
											v-if="r.rating === 'bad'"
											type="button"
											class="btn small admin-copy"
											:class="{ selected: copied === r.id }"
											:aria-label="copied === r.id ? 'Copied' : 'Copy input'"
											:title="copied === r.id ? 'Copied' : 'Copy input'"
											@click.prevent.stop="copyText(r.id, inputText(r))"
										>
											<i :class="copied === r.id ? 'icon-check' : 'icon-copy'"></i>
										</button>
									</span>
									<span class="admin-col-time">{{ r.ts.slice(11, 16) }}</span>
								</summary>
								<div class="admin-detail">
									<button
										type="button"
										class="btn small admin-id"
										:class="{ selected: copied === `id:${r.id}` }"
										:title="copied === `id:${r.id}` ? 'Copied' : `Copy id ${r.id}`"
										@click.prevent.stop="copyText(`id:${r.id}`, r.id)"
									>
										<i :class="copied === `id:${r.id}` ? 'icon-check' : 'icon-copy'"></i>
										{{ r.id.slice(0, 8) }}
									</button>
									<span class="admin-chips">{{
										r.output ? chipsSummary(r) || 'empty' : 'no search'
									}}</span>
									<span class="admin-chips">User near: {{ r.input.near || 'not shared' }}</span>
									<pre class="admin-out">{{ JSON.stringify(r.output, null, 2) }}</pre>
									<p v-if="r.resolved" class="admin-note final">
										{{ r.labelNote || 'No note' }}
									</p>
									<Textbox
										v-else
										:model-value="noteText(r)"
										class="admin-note"
										label="Note"
										@update:model-value="notes[r.id] = $event"
									/>
									<div class="admin-actions">
										<button
											v-if="!r.resolved"
											type="button"
											class="btn small"
											:class="{ selected: noteSaved(r) }"
											:disabled="!noteText(r).trim() || noteSaved(r)"
											@click="saveNote(r)"
										>
											{{ noteSaved(r) ? 'Note saved' : 'Save note' }}
										</button>
										<button
											v-if="!r.resolved && (r.rating === 'bad' || r.wontfix)"
											type="button"
											class="btn small"
											:disabled="ignoring === r.id"
											@click="setWontfix(r, !r.wontfix)"
										>
											{{ r.wontfix ? 'Reopen' : "Won't fix" }}
										</button>
										<button
											type="button"
											class="btn small major"
											:disabled="r.resolved || r.wontfix || fixing === r.id"
											@click="fix(r)"
										>
											{{ r.resolved ? 'Resolved' : 'Mark fixed' }}
										</button>
									</div>
									<p v-if="fixErrors[r.id]" class="admin-error" role="alert">
										{{ fixErrors[r.id] }}
									</p>
								</div>
							</details>
						</li>
					</ul>
				</template>
				<div class="admin-pager">
					<button type="button" class="btn small" :disabled="!offset" @click="offset -= MAX">
						Newer
					</button>
					<span
						>{{ filtered.length ? offset + 1 : 0 }}-{{ offset + visible.length }} of
						{{ filtered.length }}</span
					>
					<button
						type="button"
						class="btn small"
						:disabled="offset + MAX >= filtered.length"
						@click="offset += MAX"
					>
						Older
					</button>
				</div>
			</section>
		</div>
	</main>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue';
import { DATE_FORMAT, dateToString } from '../../../helpers/datetime';
import Chart from '../components/Chart.vue';
import Donut from '../components/Donut.vue';
import Radio from '../components/Radio.vue';
import Select from '../components/Select.vue';
import Textbox from '../components/Textbox.vue';
import { emitPhase } from '../components/emitPhase';
import { CHART_WIDTH, type ChartUiModel } from '../components/chartModel';
import type { DonutUiModel } from '../components/donutModel';
import {
	bucketRatings,
	chipsSummary,
	kpis,
	type AdminRecord,
	FEEDBACK_FLUSH_MS,
} from '../../../helpers/geoCanvas/adminStats';
import { useAdminFeedbackStore } from '../store';
import { connectAdminSocket } from '../utils/adminSocket';

const MAX = 50;
const FALSE_WARN_PERCENT = 20;
const NEAR_TOP = 80;
const NEW_MS = 3000;
const FLASH_MS = 800;
const TABS = [
	{ value: 'feedback', text: 'Feedback' },
	{ value: 'tests', text: 'Tests' },
];
type TestRow = {
	key: string;
	file: string;
	name: string;
	passed: boolean;
	ms: number;
	error?: string;
	createdAt: string;
};
const RATINGS = [
	{ value: '', text: 'All' },
	{ value: 'good', text: 'Good' },
	{ value: 'bad', text: 'Bad' },
];

const store = useAdminFeedbackStore();
const authed = ref(false);
const token = ref('');
const error = ref('');
const rating = ref('');
const tab = ref('feedback');
const tests = ref<{ runAt: string | null; total: number; failed: number; tests: TestRow[] }>({
	runAt: null,
	total: 0,
	failed: 0,
	tests: [],
});
// Failed first, then the run order.
const testRows = computed(() => [
	...tests.value.tests.filter((t) => !t.passed),
	...tests.value.tests.filter((t) => t.passed),
]);
const search = ref('');
const offset = ref(0);
const notes = reactive<Record<string, string>>({});
const fixErrors = reactive<Record<string, string>>({});
const now = ref(Date.now());
const loading = ref(true);
const loadFailed = ref(false);
const unseen = ref(0);
const fresh = ref(new Set<string>());
const changed = reactive<Record<string, boolean>>({});
let lastFirst: string | undefined;
let closeSocket: (() => void) | null = null;
let tick: ReturnType<typeof setInterval> | undefined;

const filtered = computed(() => {
	const q = search.value.trim().toLowerCase();
	return store.records.filter(
		(r) =>
			(!rating.value || r.rating === rating.value) &&
			(!q || inputText(r).toLowerCase().includes(q)),
	);
});
const visible = computed(() => filtered.value.slice(offset.value, offset.value + MAX));
const stats = computed(() => kpis(store.records));
const dayOptions = computed(() => store.days.map((d) => ({ value: d, text: d })));
const dayModel = computed({
	get: () => store.day,
	set: (day: string) => void loadDay(day),
});

const countdown = computed(() => {
	const last = store.lastFlush ? Date.parse(store.lastFlush) : 0;
	const left = Math.max(0, (last || now.value) + FEEDBACK_FLUSH_MS - now.value);
	return `${Math.floor(left / 60000)}:${String(Math.floor((left % 60000) / 1000)).padStart(2, '0')}`;
});

// Charts are secondary and collapsed; height = chart width so every chart is 1:1.
const CHART_HEIGHT = CHART_WIDTH;
const lineModel = computed<ChartUiModel>(() => {
	const b = bucketRatings(store.records, now.value);
	return {
		type: 'line',
		title: 'Ratings per 10 minutes',
		height: CHART_HEIGHT,
		labels: b.labels,
		series: [
			{ name: 'Good', values: b.good, theme: 'safe' },
			{ name: 'Bad', values: b.bad, theme: 'danger' },
		],
	};
});
const donutModel = computed<DonutUiModel>(() => ({
	title: 'Good and bad share',
	segments: [
		{ label: 'Good', value: stats.value.good, theme: 'safe' },
		{ label: 'Bad', value: stats.value.bad, theme: 'danger' },
	],
	centerText: String(stats.value.total),
	centerLabel: 'ratings',
}));

watch([rating, search], () => (offset.value = 0));
watch(tab, (t) => t === 'tests' && void loadTests());

/** Row text: the searched query, else the raw text that never ran. */
function inputText(r: AdminRecord) {
	return r.input.query || r.input.raw || '';
}

async function loadTests() {
	const res = await fetch('/api/admin/geo-canvas/tests').catch(() => null);
	if (res?.ok) tests.value = await res.json();
}

// New live records: highlight at top, else count them in the "N new" pill.
watch(
	() => store.records[0]?.id,
	() => {
		const list = store.records;
		const first = list[0]?.id;
		if (!first || first === lastFirst) return;
		const prev = lastFirst;
		lastFirst = first;
		if (!prev) return;
		const idx = list.findIndex((r) => r.id === prev);
		const added = (idx < 0 ? list : list.slice(0, idx)).map((r) => r.id);
		if (window.scrollY > NEAR_TOP || offset.value) unseen.value += added.length;
		else {
			fresh.value = new Set(added);
			setTimeout(() => (fresh.value = new Set()), NEW_MS);
		}
	},
);

// KPI change: flash the card for one animation cycle.
watch(stats, (next, prev) => {
	for (const k of Object.keys(next) as (keyof typeof next)[]) {
		if (next[k] === prev[k]) continue;
		changed[k] = true;
		setTimeout(() => (changed[k] = false), FLASH_MS);
	}
});

function showNew() {
	unseen.value = 0;
	offset.value = 0;
	window.scrollTo({ top: 0, behavior: 'smooth' });
}
function onScroll() {
	if (unseen.value && !offset.value && window.scrollY <= NEAR_TOP) unseen.value = 0;
}
function clearFilters() {
	rating.value = '';
	search.value = '';
}

async function loadDay(day = '') {
	loadFailed.value = false;
	let res: Response;
	try {
		res = await fetch(`/api/admin/geo-canvas/records${day ? `?day=${day}` : ''}`);
	} catch {
		loadFailed.value = true;
		loading.value = false;
		return false;
	}
	if (res.status === 401) {
		authed.value = false;
		return false;
	}
	if (!res.ok) {
		loadFailed.value = true;
		loading.value = false;
		return false;
	}
	const data = await res.json();
	store.setRecords(data.records, data.day || '', data.days);
	store.applyStats(data.stats);
	lastFirst = store.records[0]?.id;
	fresh.value = new Set();
	unseen.value = 0;
	offset.value = 0;
	loading.value = false;
	return true;
}

function connect() {
	closeSocket?.();
	closeSocket = connectAdminSocket(
		(msg) => store.onMessage(msg),
		(s) => (store.wsState = s),
	);
}

async function start() {
	authed.value = await loadDay();
	if (authed.value) connect();
}

async function login() {
	error.value = '';
	const res = await fetch('/api/admin/login', {
		method: 'POST',
		headers: { 'Content-Type': 'application/json' },
		body: JSON.stringify({ token: token.value }),
	});
	token.value = '';
	if (res.ok) await start();
	else error.value = res.status === 404 ? 'Admin is off' : 'Invalid token';
}

const fixing = ref('');
const copied = ref('');

/** Copy text; the button keyed `key` shows a check for a moment. */
function copyText(key: string, text: string) {
	navigator.clipboard
		?.writeText(text)
		.then(() => {
			copied.value = key;
			setTimeout(() => copied.value === key && (copied.value = ''), FLASH_MS * 2);
		})
		.catch(() => {});
}

/** The note box shows the saved note until the admin edits it. */
const noteText = (r: AdminRecord) => notes[r.id] ?? r.labelNote ?? '';
const noteSaved = (r: AdminRecord) => !!r.labelNote && noteText(r).trim() === r.labelNote;

async function saveNote(r: AdminRecord) {
	const note = noteText(r).trim();
	if (!note) return;
	const res = await fetch('/api/admin/geo-canvas/label', {
		method: 'POST',
		headers: { 'Content-Type': 'application/json' },
		body: JSON.stringify({ id: r.id, note }),
	});
	if (res.ok) store.applyLabel(r.id, { note });
}

const ignoring = ref('');
/** Ignore a report sent by mistake (or reopen it). A typed note is saved with it. */
async function setWontfix(r: AdminRecord, wontfix: boolean) {
	ignoring.value = r.id;
	const note = noteText(r).trim() || undefined;
	const res = await fetch('/api/admin/geo-canvas/label', {
		method: 'POST',
		headers: { 'Content-Type': 'application/json' },
		body: JSON.stringify({ id: r.id, wontfix, note }),
	}).catch(() => null);
	ignoring.value = '';
	fixErrors[r.id] = res?.ok ? '' : 'Could not save';
	if (res?.ok) store.applyLabel(r.id, { wontfix, note });
}

/** Fixed: the server adds a test case from the current parser output, then marks it resolved. */
async function fix(r: AdminRecord) {
	fixing.value = r.id;
	const note = noteText(r).trim() || undefined;
	const res = await fetch('/api/admin/geo-canvas/fix', {
		method: 'POST',
		headers: { 'Content-Type': 'application/json' },
		body: JSON.stringify({ id: r.id, day: r.ts.slice(0, 10), note }),
	}).catch(() => null);
	fixing.value = '';
	// Refused: the report still fails on the current parser; say why.
	fixErrors[r.id] = res?.ok ? '' : (await res?.json().catch(() => null))?.error || 'Fix failed';
	if (res?.ok) {
		store.applyLabel(r.id, { resolved: true, note });
		emitPhase('labeled', 'adminGeoCanvas', null);
	}
}

onMounted(() => {
	tick = setInterval(() => (now.value = Date.now()), 1000);
	window.addEventListener('scroll', onScroll, { passive: true });
	start();
});
onBeforeUnmount(() => {
	clearInterval(tick);
	window.removeEventListener('scroll', onScroll);
	closeSocket?.();
});
</script>
