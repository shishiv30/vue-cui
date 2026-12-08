<template>
	<article
		v-if="model"
		ref="rootEl"
		class="article shadow corner article-card"
		:class="model.className"
	>
		<button
			v-if="toggleStatus !== null"
			type="button"
			class="article-toggle"
			:class="{ on: toggleStatus }"
			:aria-label="toggleLabel"
			:aria-pressed="toggleStatus"
			@click="onToggle"
		>
			<i :class="toggleIcon"></i>
		</button>
		<a v-if="href" :href="href">
			<address class="f6 text-gray text-bold">{{ model.title }}</address>
		</a>
		<address v-else class="f6 text-gray text-bold">{{ model.title }}</address>
		<div v-if="model.sub" class="sub f7">{{ model.sub }}</div>
		<dl v-if="fields.length" class="dict">
			<template v-for="(field, index) in fields" :key="index">
				<dd v-if="field.value" :class="field.className">{{ field.value }}</dd>
				<dt v-if="field.key" :title="field.desc">{{ field.key }}</dt>
			</template>
		</dl>
		<div v-if="model.score" class="article-score" :class="model.scoreClass">{{ model.score }}</div>
		<figure v-else>
			<Slider v-if="slider" :model="slider" />
			<img
				v-else
				ref="imgEl"
				ratio
				:src="imgSrc"
				:alt="model.imgAlt"
				loading="lazy"
				:data-src-loaded="imgLoaded ? '' : undefined"
				@load="imgLoaded = true"
				@error="onImgError"
			/>
			<figcaption v-if="model.imgTag">{{ model.imgTag }}</figcaption>
		</figure>
		<div v-if="attrs.length" class="attrs">
			<span v-for="(attr, index) in attrs" :key="index" class="attr" :class="attr.className"
				><i v-if="attr.icon" :class="attr.icon"></i>{{ attr.text }}</span
			>
		</div>
		<footer v-if="model.desc || model.caption">
			<div v-if="model.desc" class="desc">{{ model.desc }}</div>
			<div v-if="model.caption" class="caption">{{ model.caption }}</div>
		</footer>
	</article>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue';
import type { ArticleUiModel } from './articleModel';
import { assetUrl } from './assetUrl';
import type { SliderUiModel } from './sliderModel';
import Slider from './Slider.vue';
import { emitPhase } from './emitPhase';

const props = withDefaults(
	defineProps<{
		model: ArticleUiModel;
		toggleStatus?: boolean | null;
		toggleStyle?: 'heart' | 'star' | 'bookmark';
		/** Load all photos in a slider. Off: only the first photo. */
		slider?: boolean;
	}>(),
	{ toggleStatus: null, toggleStyle: 'heart', slider: false },
);

const emit = defineEmits<{ (e: 'toggle', status: boolean): void }>();

/** Constant noun per style. `aria-pressed` carries the on/off state. */
const toggleLabels = { heart: 'Favorite', star: 'Star', bookmark: 'Bookmark' };
const toggleLabel = computed(() => toggleLabels[props.toggleStyle]);
const toggleIcon = computed(() => [props.toggleStyle, props.toggleStatus ? 'on' : 'off']);

function onToggle() {
	emit('toggle', !props.toggleStatus);
}

const rootEl = ref<HTMLElement | null>(null);

const imgEl = ref<HTMLImageElement | null>(null);
/** Mirrors the `data-src-loaded` attribute that `v-lazyload` sets, which the card styles key on. */
const imgLoaded = ref(false);
const failedSrc = ref('');
/** Horizontal cards always show an image, so they fall back to the N/A placeholder. */
const fallbackImg = computed(
	() =>
		props.model.fallbackImg ||
		(/\bhorizontal\b/.test(props.model.className ?? '') ? assetUrl('/images/n_a.svg') : ''),
);
const imgSrc = computed(() => {
	const src = props.model.img;
	return (src && src !== failedSrc.value ? src : fallbackImg.value) || undefined;
});

/** `slider` on and more than one photo: a slider with prev/next arrows. */
const slider = computed<SliderUiModel | null>(() => {
	if (!props.slider) {
		return null;
	}
	const images = props.model.images ?? [];
	return images.length > 1 ? { images, alt: props.model.imgAlt, switch: 'click' } : null;
});

function onImgError() {
	imgLoaded.value = false;
	failedSrc.value = props.model.img ?? '';
}

const fields = computed(() => props.model.fields ?? []);
const attrs = computed(() => (props.model.attrs ?? []).filter((attr) => attr.text || attr.icon));

const href = computed(() => {
	const item = props.model;
	let url = '';
	if (item.href) {
		url = item.href;
	} else if (item.path) {
		url = item.path;
	}
	if (!url || !item.id) {
		return url;
	}
	const base = url.replace(/\/$/, '');
	return `${base}/detail_${encodeURIComponent(item.id)}`;
});

onMounted(() => {
	// The image may have finished loading before hydration attached @load.
	if (imgEl.value?.complete && imgEl.value.naturalWidth) {
		imgLoaded.value = true;
	}
	emitPhase('init', 'article', rootEl.value);
	emitPhase('initialed', 'article', rootEl.value);
	emitPhase('load', 'article', rootEl.value);
	emitPhase('loaded', 'article', rootEl.value);
	emitPhase('render', 'article', rootEl.value);
	emitPhase('rendered', 'article', rootEl.value);
});

onBeforeUnmount(() => {
	emitPhase('destroy', 'article', rootEl.value);
	emitPhase('destroyed', 'article', rootEl.value);
});
</script>
