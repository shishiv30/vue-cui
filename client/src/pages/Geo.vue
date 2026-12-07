<template>
	<main id="main" role="main" class="geo-page" :class="{ active: text }">
		<section class="geo-page-results">
			<p v-if="!text" class="geo-page-hint">
				Type a state, city, county, zip or neighborhood
				<br />
				<small>{{ status }}</small>
			</p>
			<p v-else-if="!groups.length" class="geo-page-hint">No match</p>
			<section v-for="group in groups" :key="group.type" class="geo-page-group">
				<h2 class="geo-page-type">{{ group.type }}</h2>
				<article
					v-for="item in group.items.slice(0, MAX)"
					:key="item.path || item.input"
					class="panel inline corner-1 geo-page-item"
					:class="{ suggested: item.suggested }"
				>
					<header>
						<h3 class="f5">{{ label(item) }}</h3>
					</header>
					<p>{{ item.path }}</p>
					<footer>
						<span>{{ item.lat }}, {{ item.lng }}</span>
						<span v-if="item.population">pop {{ item.population }}</span>
					</footer>
				</article>
			</section>
		</section>
		<footer class="geo-page-input">
			<span>{{ text }}</span><i class="geo-page-caret"></i>
		</footer>
	</main>
</template>

<script setup lang="ts">
import { ref, watch, onMounted, onBeforeUnmount } from 'vue';
import { loadGeo, syncGeo, geoCount, searchGeoOffline } from '../utils/geoCache';
import { GEO_TYPES } from '../../../helpers/geoQuery';

const MAX = 5;
const text = ref('');
const status = ref('Loading offline geo data…');
const groups = ref<{ type: string; items: any[] }[]>([]);
let timer: ReturnType<typeof setTimeout> | undefined;
let seq = 0;

function label(item: any) {
	const name = item.name || item[item.type] || item.input;
	return item.type === 'state' ? name : `${name}, ${item.state}`;
}

function onKey(e: KeyboardEvent) {
	if (e.metaKey || e.ctrlKey || e.altKey) return;
	if (e.key === 'Backspace') text.value = text.value.slice(0, -1);
	else if (e.key === 'Escape') text.value = '';
	else if (e.key.length === 1) text.value += e.key;
	else return;
	e.preventDefault();
}

async function search(value: string) {
	const id = ++seq;
	if (geoCount()) {
		groups.value = searchGeoOffline(value, MAX);
		return;
	}
	const lists = await Promise.all(
		GEO_TYPES.map((type) =>
			fetch(`/api/geo?type=${type}&size=${MAX}&text=${encodeURIComponent(value)}`)
				.then((r) => r.json())
				.then((r) => ({ type, items: r.data || [] }))
				.catch(() => ({ type, items: [] })),
		),
	);
	if (id === seq) groups.value = lists.filter((g) => g.items.length);
}

watch(text, (value) => {
	clearTimeout(timer);
	const query = value.trim();
	if (!query) {
		seq++;
		groups.value = [];
		return;
	}
	timer = setTimeout(() => search(query), 200);
});

onMounted(async () => {
	window.addEventListener('keydown', onKey);
	const stored = await loadGeo();
	if (stored) status.value = `${stored.toLocaleString()} geos offline`;
	try {
		const total = await syncGeo((done, all) => {
			status.value = `Syncing states ${done}/${all}…`;
		});
		status.value = `${total.toLocaleString()} geos offline`;
	} catch {
		status.value = stored
			? `${stored.toLocaleString()} geos offline (sync failed)`
			: 'Offline data unavailable';
	}
	if (text.value.trim()) search(text.value.trim());
});
onBeforeUnmount(() => window.removeEventListener('keydown', onKey));
</script>
