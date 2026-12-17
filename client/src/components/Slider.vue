<template>
	<div
		v-if="model.images.length"
		ref="rootEl"
		class="slider"
		:class="[model.className, { playing }]"
		:tabindex="model.switch === 'hover' ? 0 : undefined"
		:style="model.switch === 'hover' ? { '--slider-interval': `${playInterval}ms` } : undefined"
		v-on="rootHandlers"
	>
		<div ref="listEl" class="slider-list" v-on="listHandlers" @dragstart.prevent>
			<img
				v-for="frame in frames"
				:key="frame.key"
				:class="frame.role"
				draggable="false"
				:src="model.images[frame.index]"
				:alt="label(frame.index)"
				:loading="frame.role === 'current' ? 'lazy' : undefined"
			/>
		</div>
		<div v-if="currentMeta" class="slider-info">
			<div class="slider-info-content">
				<span class="slider-info-label">
					{{ currentMeta.index }} / {{ model.imagesMeta?.length }}
				</span>
				<b class="slider-info-title">{{ currentMeta.title }}</b>
				<p class="slider-info-description">{{ currentMeta.description }}</p>
			</div>
		</div>
		<template v-if="model.switch === 'click' && length > 1">
			<button
				type="button"
				class="slider-prev"
				aria-label="Previous image"
				@click="onArrow(-1)"
			></button>
			<button
				type="button"
				class="slider-next"
				aria-label="Next image"
				@click="onArrow(1)"
			></button>
		</template>
		<div
			v-else-if="model.images.length > 1 && model.showProcess !== false"
			class="slider-processing"
			:class="{ windowed: dotOffset !== null, wrapping: dotWrapping }"
			:style="{ '--dots-visible': dotMax }"
		>
			<button
				v-for="{ dot, pos } in dotItems"
				:key="dot"
				type="button"
				:class="{ active: dot === index }"
				:style="{ '--dot-pos': pos }"
				:data-index="dot"
				:aria-label="`Go to ${dot + 1}`"
				:aria-current="dot === index ? 'true' : undefined"
				@click="go(dot)"
			></button>
		</div>
	</div>
</template>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import type { SliderUiModel } from './sliderModel';
import { emit } from '../../js/core/event.js';
import { emitPhase } from './emitPhase';

const props = defineProps<{
	/** Configuration for the slider. An empty `images` list renders nothing. */
	model: SliderUiModel;
}>();

const emitVue = defineEmits({
	/**
	 * Fires before the frame updates. The argument is the index being shown.
	 */
	change: (index: number) => typeof index === 'number',
	/**
	 * Fires after the frame updates. The argument is the current index.
	 */
	changed: (index: number) => typeof index === 'number',
});

const rootEl = ref<HTMLElement | null>(null);
const listEl = ref<HTMLElement | null>(null);
const index = ref(props.model.initialIndex ?? 0);
const length = computed(() => props.model.images.length);
const prevIndex = computed(() => (index.value + length.value - 1) % length.value);
const nextIndex = computed(() => (index.value + 1) % length.value);
const currentMeta = computed(() => props.model.imagesMeta?.[index.value]);

/**
 * More dots than `processMaxCount` (default 5): show that many, centered on the active dot and
 * clamped at both ends; `dotOffset` is the first visible dot, or null when all dots fit.
 * Only the window plus one hidden dot per side is rendered; CSS animates each dot's `--dot-pos`.
 */
const dotMax = computed(() => props.model.processMaxCount ?? 5);
const dotOffset = computed(() => {
	const max = dotMax.value;
	if (max <= 0 || length.value <= max) {
		return null;
	}
	return Math.min(Math.max(index.value - Math.floor(max / 2), 0), length.value - max);
});
const dotItems = ref<{ dot: number; pos: number }[]>([]);
/** True while the dots jump more than one slot (a wrap): highlight and group move together. */
const dotWrapping = ref(false);
let dotTimer = 0;

/** Dot indexes rendered for a window offset (one hidden dot per side). */
function dotRange(offset: number) {
	const first = Math.max(offset - 1, 0);
	const last = Math.min(offset + dotMax.value, length.value - 1);
	return Array.from({ length: last - first + 1 }, (_, i) => first + i);
}

/**
 * Two-phase slide: render the old and new dots at the old slots, then shift every dot by the same
 * amount so CSS slides the group. When the windows touch, the shift is the offset change; on a wrap
 * (last to first) they don't, so the new dots are parked right beside the old ones first.
 * Afterwards only the new window stays in the HTML. Reduced motion: CSS drops the transition.
 */
watch(
	[dotOffset, length],
	async ([to], [from]) => {
		clearTimeout(dotTimer);
		dotWrapping.value = false;
		if (to === null) {
			dotItems.value = props.model.images.map((_, dot) => ({ dot, pos: dot }));
			return;
		}
		const newDots = dotRange(to);
		const settled = newDots.map((dot) => ({ dot, pos: dot - to }));
		if (from === null || from === undefined || from === to) {
			dotItems.value = settled;
			return;
		}
		const oldDots = dotRange(from);
		const [first, last] = [newDots[0], newDots[newDots.length - 1]];
		const [oldFirst, oldLast] = [oldDots[0], oldDots[oldDots.length - 1]];
		const touching = first <= oldLast + 1 && oldFirst <= last + 1;
		const shift = touching
			? from - to
			: to < from
				? last - to - (oldFirst - from) + 1
				: -(oldLast - from - (first - to) + 1);
		const old = new Set(oldDots);
		const start = [...new Set([...oldDots, ...newDots])].map((dot) => ({
			dot,
			pos: old.has(dot) ? dot - from : dot - to - shift,
		}));
		dotWrapping.value = Math.abs(to - from) > 1;
		dotItems.value = start;
		await nextTick();
		void rootEl.value?.offsetWidth;
		dotItems.value = start.map(({ dot, pos }) => ({ dot, pos: pos + shift }));
		// Drop the dots that slid out once the CSS transition (delay + slide) is over.
		dotTimer = window.setTimeout(() => {
			dotItems.value = settled;
			dotWrapping.value = false;
		}, 600);
	},
	{ immediate: true },
);

/** `switch` sliders load only the current image until the user first points at them. */
const armed = ref(!props.model.switch);
const neighbors = computed(() => armed.value && length.value > 1);
/**
 * The rendered frames, keyed by image index: a switch only swaps the prev/current/next classes
 * (CSS `order` places them), so kept frames keep their `src` and never reload.
 */
const frames = computed(() => {
	const current = { role: 'current', index: index.value, key: index.value };
	if (!neighbors.value) {
		return [current];
	}
	const prev = { role: 'prev', index: prevIndex.value, key: prevIndex.value };
	// Two images: prev and next are the same image, so next needs its own key.
	const next = {
		role: 'next',
		index: nextIndex.value,
		key: nextIndex.value === prevIndex.value ? -1 : nextIndex.value,
	};
	return [prev, current, next];
});
const playing = ref(false);
let playTimer = 0;
const playInterval = props.model.interval ?? 2000;
/**
 * Default sliders drag. `switch` sliders skip the drag listeners (cheap in a 50-card grid)
 * and listen on the root instead: `hover` plays while a mouse hovers or while the slider has
 * focus (a tap on touch screens, or keyboard); `click` preloads for the arrows.
 */
const listHandlers = props.model.switch
	? {}
	: { pointerdown: onDown, pointermove: onMove, pointerup: onUp, pointercancel: onUp };
const rootHandlers =
	props.model.switch === 'hover'
		? { pointerenter: onEnter, pointerleave: onLeave, focusin: onFocusIn, focusout: onFocusOut }
		: props.model.switch === 'click'
			? { pointerenter: arm }
			: {};

let dragging = false;
let startX = 0;
let delta = 0;
let snapTimer = 0;
/** True while a slide animates; new slides wait for it to land. */
let sliding = false;

function label(i: number) {
	const alt = props.model.alt || '';
	if (!alt || length.value <= 1) {
		return alt;
	}
	return `${alt} (${i + 1} of ${length.value})`;
}

function place() {
	const el = listEl.value;
	if (!el) {
		return;
	}
	el.style.transition = 'none';
	// Percent, not px: the settled strip follows a window resize. Only a drag uses px.
	el.style.transform = neighbors.value ? 'translateX(-100%)' : '';
}

/** Render the prev/next images, then position the strip on the current one. */
async function arm() {
	if (armed.value) {
		return;
	}
	armed.value = true;
	await nextTick();
	place();
}

function go(i: number) {
	if (i === index.value || i < 0 || i >= length.value) {
		return index.value;
	}
	emit('change.slider', [rootEl.value, i]);
	emitVue('change', i);
	index.value = i;
	place();
	emit('changed.slider', [rootEl.value, index.value]);
	emitVue('changed', index.value);
	return index.value;
}

watch(
	() => props.model.initialIndex,
	(nextIndex) => {
		if (typeof nextIndex === 'number') {
			go(nextIndex);
		}
	},
);

function next() {
	return go(nextIndex.value);
}

/** Time of the last arrow click, for click pacing. */
let lastClick = 0;

/** Normal slide length: autoplay and arrows glide; drag snaps stay quick. */
function baseDuration() {
	return props.model.duration ?? (props.model.switch ? 0.5 : 0.2);
}

/**
 * Arrow click. Clicks during a running slide are ignored, but every click counts for pacing:
 * the next slide fits inside the gap between the last two clicks (25%–100% of the normal
 * length), so fast clicking gives fast slides.
 */
function onArrow(step: 1 | -1) {
	const now = performance.now();
	const gap = (now - lastClick) / 1000;
	lastClick = now;
	const base = baseDuration();
	// 85% of the gap: the slide lands before the next click at the same pace.
	void slide(step, Math.min(base, Math.max(base * 0.25, gap * 0.85)));
}

/** Animate one frame left (1) or right (-1), then settle on the new index. No-op mid-slide. */
async function slide(step: 1 | -1, duration = baseDuration()) {
	if (sliding) {
		return;
	}
	await arm();
	const el = listEl.value;
	const target = step > 0 ? nextIndex.value : prevIndex.value;
	if (!el || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
		go(target);
		return;
	}
	void el.offsetWidth;
	el.style.transition = `transform ${duration}s ease-in-out`;
	el.style.transform = `translateX(${-100 * (1 + step)}%)`;
	sliding = true;
	snapTimer = window.setTimeout(() => {
		sliding = false;
		go(target);
	}, duration * 1100);
}

function play() {
	playing.value = length.value > 1;
}

function stop() {
	playing.value = false;
}

// Hover autoplay: wait one interval on each landed frame (autoplay or a dot click), then slide.
// The active dot's drain shows the wait.
if (props.model.switch === 'hover') {
	watch([index, playing], () => {
		clearTimeout(playTimer);
		if (playing.value) {
			playTimer = window.setTimeout(() => slide(1), playInterval);
		}
	});
}

function onEnter(event: PointerEvent) {
	void arm();
	if (event.pointerType === 'mouse') {
		play();
	}
}

function onLeave(event: PointerEvent) {
	// Touch fires pointerleave right after the tap; there focus decides when to stop.
	if (event.pointerType === 'mouse') {
		stop();
	}
}

function onFocusIn() {
	void arm();
	play();
}

function onFocusOut(event: FocusEvent) {
	if (!rootEl.value?.contains(event.relatedTarget as Node | null)) {
		stop();
	}
}

function prev() {
	return go(prevIndex.value);
}

defineExpose({
	/** Advance to the next image. Emits change.slider, then changed.slider, and returns the index. */
	next,
	/** Return to the previous image. Emits change.slider, then changed.slider, and returns the index. */
	prev,
});

function onKey(event: KeyboardEvent) {
	const tag = document.activeElement?.tagName;
	if (tag === 'INPUT' || tag === 'TEXTAREA' || length.value <= 1) {
		return;
	}
	if (event.key === 'ArrowLeft') {
		event.preventDefault();
		prev();
	} else if (event.key === 'ArrowRight') {
		event.preventDefault();
		next();
	}
}

function onDown(event: PointerEvent) {
	if (length.value <= 1) {
		return;
	}
	event.preventDefault();
	dragging = true;
	startX = event.clientX;
	delta = 0;
	(event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
	place();
}

function onMove(event: PointerEvent) {
	const el = listEl.value;
	if (!dragging || !el) {
		return;
	}
	event.preventDefault();
	delta = event.clientX - startX;
	el.style.transition = 'none';
	el.style.transform = `translateX(calc(-100% + ${delta}px))`;
}

function onUp(event: PointerEvent) {
	const el = listEl.value;
	if (!dragging || !el) {
		return;
	}
	event.preventDefault();
	dragging = false;
	const throttle = props.model.throttle ?? 50;
	if (delta > throttle) {
		slide(-1);
	} else if (delta < -throttle) {
		slide(1);
	} else {
		el.style.transition = `transform ${baseDuration()}s`;
		el.style.transform = 'translateX(-100%)';
	}
	delta = 0;
}

onMounted(() => {
	emitPhase('init', 'slider', rootEl.value);
	emitPhase('initialed', 'slider', rootEl.value);
	emitPhase('load', 'slider', rootEl.value);
	emitPhase('loaded', 'slider', rootEl.value);
	emitPhase('render', 'slider', rootEl.value);
	place();
	if (!props.model.switch) {
		document.addEventListener('keydown', onKey);
	}
	emitPhase('rendered', 'slider', rootEl.value);
});

onBeforeUnmount(() => {
	emitPhase('destroy', 'slider', rootEl.value);
	document.removeEventListener('keydown', onKey);
	window.clearTimeout(snapTimer);
	window.clearTimeout(dotTimer);
	window.clearTimeout(playTimer);
	emitPhase('destroyed', 'slider', rootEl.value);
});
</script>
