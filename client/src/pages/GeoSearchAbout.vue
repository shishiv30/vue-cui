<template>
	<div class="page-geo-about">
		<PageHeader :model="header" />
		<main id="main" class="geo-about" data-geo-about="slides">
			<section
				class="geo-deck"
				:aria-label="`Geo search presentation, slide ${index + 1} of ${slides.length}`"
				tabindex="0"
				@keydown="onKey"
				@pointerdown="onPointerDown"
				@pointerup="onPointerUp"
			>
				<p class="geo-deck-status" aria-live="polite">
					Slide {{ index + 1 }} of {{ slides.length }}: {{ slide.title }}
				</p>
				<article
					v-for="(item, i) in slides"
					:id="item.id"
					:key="item.id"
					class="geo-slide"
					:class="{ active: i === index }"
					:aria-hidden="i === index ? 'false' : 'true'"
					aria-roledescription="slide"
				>
					<div class="geo-slide-stage">
						<header class="geo-slide-head">
							<p v-if="item.kicker" class="geo-slide-kicker">{{ item.kicker }}</p>
							<h1 v-if="i === 0" class="geo-slide-title">{{ item.title }}</h1>
							<h2 v-else class="geo-slide-title">{{ item.title }}</h2>
							<p v-if="item.lead" class="geo-slide-lead">{{ item.lead }}</p>
						</header>
						<GeoSearchAboutVisual :slide="item" />
						<p v-if="item.note" class="geo-slide-note">{{ item.note }}</p>
						<ul v-if="item.steps" class="geo-slide-steps">
							<li v-for="step in item.steps" :key="step">{{ step }}</li>
						</ul>
						<ul v-if="item.functions" class="geo-slide-code" aria-label="Core functions">
							<li v-for="name in item.functions" :key="name">
								<code>{{ name }}()</code>
							</li>
						</ul>
						<p v-if="item.links" class="geo-slide-links">
							<a v-for="link in item.links" :key="link.href" class="btn" :href="link.href">{{
								link.text
							}}</a>
						</p>
					</div>
				</article>
				<nav class="geo-deck-nav" aria-label="Slide controls">
					<button class="btn small" type="button" :disabled="index === 0" @click="go(index - 1)">
						Previous
					</button>
					<ol class="geo-deck-dots">
						<li v-for="(item, i) in slides" :key="item.id">
							<button
								type="button"
								:class="{ active: i === index }"
								:aria-current="i === index ? 'true' : undefined"
								:aria-label="`Go to slide ${i + 1}: ${item.title}`"
								@click="go(i)"
							></button>
						</li>
					</ol>
					<button
						class="btn small"
						type="button"
						:disabled="index === slides.length - 1"
						@click="go(index + 1)"
					>
						Next
					</button>
				</nav>
			</section>
		</main>
	</div>
</template>

<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue';
import PageHeader from '../components/PageHeader.vue';
import GeoSearchAboutVisual from './GeoSearchAboutVisual.vue';
import { usePageHeader } from './usePageHeader';
import { GEO_SEARCH_SLIDES } from './geoSearchAbout';

const header = usePageHeader();
const slides = GEO_SEARCH_SLIDES;
const index = ref(0);
const slide = computed(() => slides[index.value]);
let pointerX = 0;

function clamp(next: number) {
	return Math.min(slides.length - 1, Math.max(0, next));
}

function go(next: number) {
	index.value = clamp(next);
	if (typeof history === 'undefined') return;
	const hash = `#${index.value + 1}`;
	if (location.hash !== hash) history.replaceState(null, '', hash);
}

function readHash() {
	const n = Number.parseInt(location.hash.replace('#', ''), 10);
	if (Number.isFinite(n)) index.value = clamp(n - 1);
}

function onKey(event: KeyboardEvent) {
	const target = event.target as HTMLElement | null;
	if (target?.closest('a, button, input, select, textarea')) return;
	if (event.key === 'ArrowRight' || event.key === 'PageDown' || event.key === ' ') {
		event.preventDefault();
		go(index.value + 1);
	} else if (event.key === 'ArrowLeft' || event.key === 'PageUp') {
		event.preventDefault();
		go(index.value - 1);
	} else if (event.key === 'Home') {
		event.preventDefault();
		go(0);
	} else if (event.key === 'End') {
		event.preventDefault();
		go(slides.length - 1);
	}
}

function onPointerDown(event: PointerEvent) {
	pointerX = event.clientX;
}

function onPointerUp(event: PointerEvent) {
	const delta = event.clientX - pointerX;
	if (Math.abs(delta) < 50) return;
	go(index.value + (delta < 0 ? 1 : -1));
}

function onHash() {
	readHash();
}

onMounted(() => {
	document.title = 'Geo search';
	readHash();
	window.addEventListener('hashchange', onHash);
});

onUnmounted(() => {
	window.removeEventListener('hashchange', onHash);
});
</script>
