<template>
	<header
		ref="rootEl"
		class="header"
		:class="[{ sticky: model.sticky === 'true', 'header-close': closed }, model.className]"
	>
		<div class="header-overlay" @click="hideMenu"></div>
		<div class="header-bar">
			<a href="javascript:;" class="menu-img" v-theme aria-label="CUI Logo"></a>
			<div v-if="model.search" class="input gray right" :class="{ left: model.search.save }">
				<button
					v-if="model.search.save"
					type="button"
					class="btn header-save"
					:class="{ saved: model.search.save.saved }"
					aria-label="Save search"
					:aria-pressed="model.search.save.saved"
					@click="notify('save')"
				>
					<i
						:class="model.search.save.saved ? 'icon-bookmark' : 'icon-bookmark-o'"
						aria-hidden="true"
					></i>
				</button>
				<input
					ref="inputEl"
					:value.attr="model.search.value"
					:data-preset="model.search.value"
					@focus="selectPreset"
					@mouseup="keepSelection"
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
					v-for="(item, index) in menuItems"
					:key="(item.action ?? item.href) + item.text"
					:class="{
						'header-list': item.children && item.children.length,
						'header-menu-user': index >= model.menu.length,
					}"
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
			<div
				v-if="model.user"
				ref="userEl"
				class="header-user"
				:class="{ active: userOpen }"
				@focusout="onUserFocusOut"
			>
				<component
					:is="model.userMenu?.length ? 'button' : 'span'"
					ref="userToggleEl"
					class="header-user-toggle"
					v-bind="userToggleAttrs"
					@click="toggleUserMenu"
				>
					<span class="header-user-circle">
						<template v-if="userLetter">{{ userLetter }}</template>
						<i v-else class="icon-user" aria-hidden="true"></i>
					</span>
				</component>
				<ul v-if="model.userMenu?.length" :id="userMenuId" class="header-user-menu">
					<li v-for="item in model.userMenu" :key="(item.action ?? item.href) + item.text">
						<component
							:is="item.action ? 'button' : 'a'"
							v-bind="linkAttrs(item)"
							@click="chooseUserItem(item)"
							>{{ item.text }}</component
						>
					</li>
				</ul>
			</div>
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
import { computed, onBeforeUnmount, onMounted, ref, useId, watch } from 'vue';
import type { HeaderMenuItem, HeaderUiModel } from './headerModel';
import { emit } from '../utils/event';
import { emitPhase } from './emitPhase';
import vAutocomplete from '../directives/autocomplete';
import vTheme from '../directives/theme';
import type { AutocompleteOptions } from '../directives/autocomplete';
import { getLabelByGeo, getPathByGeo } from '../../../helpers/geo';

const props = defineProps<{ model: HeaderUiModel }>();
const notify = defineEmits<{ save: [] }>();

// The attribute covers the server HTML; a typed-in box ignores it, so a new preset is set here.
const inputEl = ref<HTMLInputElement | null>(null);
watch(
	() => props.model.search?.value,
	(value) => {
		if (inputEl.value) inputEl.value.value = value ?? '';
	},
	{ flush: 'post' },
);
/** The click that focused the box must not drop the selection on mouseup. */
let justSelected = false;
function selectPreset() {
	const el = inputEl.value;
	justSelected = !!el?.value && el.value === props.model.search?.value;
	if (justSelected) el?.select();
}
function keepSelection(event: MouseEvent) {
	if (justSelected) event.preventDefault();
	justSelected = false;
}

type GeoItem = Record<string, string>;

const searchSource = computed<AutocompleteOptions>(() => ({
	source: props.model.search?.url || [],
	params: { type: props.model.search?.type || '' },
	listClass: 'header-autocomplete',
	label: (item) => getLabelByGeo(item as GeoItem),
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
const userEl = ref<HTMLElement | null>(null);
const userToggleEl = ref<HTMLElement | null>(null);
const userOpen = ref(false);
const userMenuId = useId();
const userName = computed(() => props.model.user?.firstName?.trim() ?? '');
// By code point: the first character may be a surrogate pair.
const userLetter = computed(() => Array.from(userName.value)[0]?.toUpperCase() ?? '');
/** A button with a dropdown, else a labelled picture. */
const userToggleAttrs = computed(() => {
	if (!props.model.userMenu?.length) {
		return { role: 'img', 'aria-label': userName.value || 'Signed in' };
	}
	return {
		type: 'button' as const,
		'aria-label': userName.value ? `Account menu for ${userName.value}` : 'Account menu',
		'aria-expanded': userOpen.value,
		'aria-controls': userMenuId,
	};
});
/** The signed-in user is also the last drawer item; CSS shows it on phones only. */
const menuItems = computed<HeaderMenuItem[]>(() => {
	const { menu, user, userMenu } = props.model;
	if (!user || !userMenu?.length) return menu;
	const href = userMenu.find((item) => item.href)?.href;
	return [...menu, { text: userName.value || 'Account', href, children: userMenu }];
});
let savedScrollY: number | null = null;
let lastScrollY = 0;

function setItemRef(el: unknown, index: number) {
	if (el instanceof HTMLElement) {
		itemRefs.value[index] = el;
		return;
	}
	// The item is gone (sign-out drops the user item): forget it and its open state.
	delete itemRefs.value[index];
	if (openIndex.value === index) openIndex.value = null;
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

function toggleUserMenu() {
	if (!props.model.userMenu?.length) return;
	if (!userOpen.value) hideMenu();
	userOpen.value = !userOpen.value;
}

function chooseUserItem(item: HeaderMenuItem) {
	userOpen.value = false;
	// What the action opens can give the focus back to the circle, not to a hidden item.
	if (item.action) userToggleEl.value?.focus();
	runAction(item);
}

/** A null target is a click that focused nothing (Safari): `onOutsideClick` covers it. */
function onUserFocusOut(event: FocusEvent) {
	const next = event.relatedTarget as Node | null;
	if (next && !userEl.value?.contains(next)) userOpen.value = false;
}

function onOutsideClick(event: MouseEvent) {
	if (userOpen.value && !userEl.value?.contains(event.target as Node)) userOpen.value = false;
}

function onKeydown(event: KeyboardEvent) {
	if (event.key !== 'Escape' || !userOpen.value) return;
	userOpen.value = false;
	userToggleEl.value?.focus();
}

watch(
	() => Boolean(props.model.user),
	() => (userOpen.value = false),
);

function showMenu() {
	userOpen.value = false;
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
		userOpen.value = false;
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
	// Capture: a page handler that stops the click must not keep the user menu open.
	document.addEventListener('click', onOutsideClick, true);
	document.addEventListener('keydown', onKeydown);
	emitPhase('rendered', 'header', rootEl.value);
});

onBeforeUnmount(() => {
	emitPhase('destroy', 'header', rootEl.value);
	window.removeEventListener('scroll', onScroll);
	document.removeEventListener('click', onOutsideClick, true);
	document.removeEventListener('keydown', onKeydown);
	document.body.classList.remove('body-expand-header');
	document.body.style.top = '';
	emitPhase('destroyed', 'header', rootEl.value);
});
</script>
