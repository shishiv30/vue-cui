<template>
	<header
		ref="rootEl"
		class="header"
		:class="[{ sticky: model.sticky === 'true', 'header-close': closed }, model.className]"
	>
		<div class="header-overlay" @click="hideMenu"></div>
		<div class="header-bar">
			<a href="javascript:;" class="menu-img" v-theme aria-label="CUI Logo"></a>
			<div v-if="model.search" class="input right">
				<input
					:id="model.search.inputId"
					:placeholder="model.search.placeholder"
					type="text"
					name="text"
					:autocomplete="model.search.autocomplete"
					:autocorrect="model.search.autocorrect"
					:spellcheck="model.search.spellcheck"
					v-autocomplete="searchSource"
					@autocomplete-select="goToGeo"
				/>
				<a href="javascript:;" aria-label="Do Search" class="btn">
					<i class="icon-search" role="img" aria-label="Search"></i>
				</a>
			</div>
		</div>
		<nav class="header-menu">
			<ul class="header-menu-list">
				<li
					v-for="(item, index) in model.menu"
					:key="(item.action ?? item.href) + item.text"
					:class="{ list: item.children && item.children.length }"
					:ref="(el) => setItemRef(el, index)"
				>
					<component
						:is="item.action ? 'button' : 'a'"
						v-bind="linkAttrs(item)"
						@click="runAction(item)"
						>{{ item.text }}</component
					>
					<ul v-if="item.children && item.children.length">
						<li v-for="child in item.children" :key="(child.action ?? child.href) + child.text">
							<component
								:is="child.action ? 'button' : 'a'"
								v-bind="linkAttrs(child)"
								@click="runAction(child)"
								>{{ child.text }}</component
							>
						</li>
					</ul>
					<button
						v-if="item.children && item.children.length"
						type="button"
						class="header-expand"
						:aria-label="`Expand ${item.text}`"
						@click="toggleSub(index)"
					>
						<i class="icon-caret-left" role="img" :aria-label="`Expand ${item.text}`"></i>
					</button>
				</li>
			</ul>
			<span v-if="model.user" class="header-user">{{ model.user.firstName }}</span>
			<a
				href="javascript:;"
				aria-label="Open Menu"
				class="menu-icon header-switch-link"
				@click.prevent="toggleMenu"
			>
				<i class="icon-bars f3" role="img" aria-label="Menu"></i>
			</a>
		</nav>
	</header>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue';
import type { HeaderMenuItem, HeaderUiModel } from './headerModel';
import { emit } from '../utils/event';
import { emitPhase } from './emitPhase';
import vAutocomplete from '../directives/autocomplete';
import vTheme from '../directives/theme';
import type { AutocompleteOptions } from '../directives/autocomplete';
import { getPathByGeo } from '../../../helpers/geo';

const props = defineProps<{ model: HeaderUiModel }>();

type GeoItem = Record<string, string>;

const searchSource = computed<AutocompleteOptions>(() => ({
	source: props.model.search?.url || [],
	params: { type: props.model.search?.type || '' },
	listClass: 'header-autocomplete',
	label: (item) => {
		const geo = item as GeoItem;
		return [...new Set([geo[geo.type], geo.state].filter(Boolean))].join(', ');
	},
}));

function goToGeo(e: Event) {
	const path = getPathByGeo((e as CustomEvent<GeoItem>).detail);
	if (path) {
		window.location.assign(`/property/${path}`);
	}
}

const rootEl = ref<HTMLElement | null>(null);
const closed = ref(false);
const openIndex = ref<number | null>(null);
const itemRefs = ref<HTMLElement[]>([]);
let savedScrollY: number | null = null;
let lastScrollY = 0;

function setItemRef(el: unknown, index: number) {
	if (el instanceof HTMLElement) {
		itemRefs.value[index] = el;
	}
}

function lockPhoneScroll() {
	if (window.innerWidth >= 640 || savedScrollY !== null) {
		return;
	}
	savedScrollY = window.scrollY || document.documentElement.scrollTop || 0;
	document.body.style.top = `-${savedScrollY}px`;
}

function unlockPhoneScroll() {
	if (savedScrollY === null) {
		return;
	}
	const y = savedScrollY;
	savedScrollY = null;
	document.body.style.top = '';
	window.scrollTo(0, y);
}

function hideMenu() {
	document.body.classList.remove('body-expand-header');
	unlockPhoneScroll();
	openIndex.value = null;
	itemRefs.value.forEach((el) => {
		el.classList.remove('hover');
		el.style.height = '';
	});
}

const linkAttrs = (item: HeaderMenuItem) =>
	item.action ? { type: 'button', class: 'header-action' } : { href: item.href };

function runAction(item: HeaderMenuItem) {
	if (!item.action) return;
	hideMenu();
	emit('action.header', [rootEl.value, item.action]);
}

function showMenu() {
	lockPhoneScroll();
	document.body.classList.add('body-expand-header');
}

function toggleMenu() {
	if (document.body.classList.contains('body-expand-header')) {
		hideMenu();
	} else {
		showMenu();
	}
}

function toggleSub(index: number) {
	const current = itemRefs.value[index];
	if (!current) {
		return;
	}
	if (openIndex.value === index) {
		current.classList.remove('hover');
		current.style.height = '';
		openIndex.value = null;
		return;
	}
	if (openIndex.value !== null) {
		const previous = itemRefs.value[openIndex.value];
		if (previous) {
			previous.classList.remove('hover');
			previous.style.height = '';
		}
	}
	current.classList.add('hover');
	current.style.height = `${current.scrollHeight}px`;
	openIndex.value = index;
}

function onScroll() {
	if (props.model.autoHide === false) return;
	const y = window.scrollY || document.documentElement.scrollTop || 0;
	if (y > lastScrollY) {
		closed.value = true;
	} else if (y < lastScrollY) {
		closed.value = false;
	}
	lastScrollY = y;
}

onMounted(() => {
	emitPhase('init', 'header', rootEl.value);
	emitPhase('initialed', 'header', rootEl.value);
	emitPhase('load', 'header', rootEl.value);
	emitPhase('loaded', 'header', rootEl.value);
	emitPhase('render', 'header', rootEl.value);
	lastScrollY = window.scrollY || document.documentElement.scrollTop || 0;
	window.addEventListener('scroll', onScroll, { passive: true });
	emitPhase('rendered', 'header', rootEl.value);
});

onBeforeUnmount(() => {
	emitPhase('destroy', 'header', rootEl.value);
	window.removeEventListener('scroll', onScroll);
	document.body.classList.remove('body-expand-header');
	document.body.style.top = '';
	emitPhase('destroyed', 'header', rootEl.value);
});
</script>
