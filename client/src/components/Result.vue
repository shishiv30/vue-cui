<template>
	<section class="result">
		<!-- One h1 per page: the open listing's title wins, so the heading steps down to text. -->
		<div class="result-title">
			<component :is="asHeading ? 'h1' : 'h2'" v-if="heading" class="f4 text-bold">
				{{ heading }}
			</component>
			<details
				v-if="sortOptions.length"
				ref="sortEl"
				class="result-sort"
				@focusout="onSortFocusOut"
			>
				<summary>{{ sortText }}</summary>
				<ul>
					<li v-for="option in sortOptions" :key="option.href">
						<a :href="option.href" :class="{ active: option.active }">{{ option.text }}</a>
					</li>
				</ul>
			</details>
			<PropertySwitch
				v-if="!inDetail"
				:view="chat ? 'chat' : view === 'map' ? 'map' : 'grid'"
				:has-map="view === 'map' || !!viewHref"
				:map-href="view !== 'map' ? viewHref : null"
				@map="emit('viewSwitch')"
				@chat="emit('chat')"
			/>
		</div>
		<div v-show="showList" class="result-list">
			<p v-if="!articles.length && signInRequired" class="result-empty">
				Sign in to see results.
				<button type="button" class="link" @click="emit('signIn')">Sign in</button>
			</p>
			<p v-else-if="!articles.length" class="result-empty">
				No homes match this search.
				<a v-if="showReset" href="" @click.prevent="resetFilters">Reset filters</a>
			</p>
			<ul v-else>
				<li
					v-for="(article, index) in articles"
					:key="article.id || index"
					class="item"
					@mouseenter="emitBus('hover.result', [article.id ?? null])"
					@mouseleave="emitBus('hover.result', [null])"
				>
					<Article
						:model="{ fallbackImg: '/images/n_a.svg', ...article }"
						slider
						:toggle-status="favoriteIds ? favoriteIds.includes(String(article.id)) : null"
						@toggle="(on) => emit('favorite', String(article.id), on)"
					/>
				</li>
			</ul>
		</div>
		<Pagination
			v-show="showList"
			class="result-pagination"
			:model="pagination"
			@change="emit('page', $event)"
		/>
	</section>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue';
import { emit as emitBus } from '../utils/event';
import Article from './Article.vue';
import type { ArticleUiModel } from './articleModel';
import Pagination from './Pagination.vue';
import PropertySwitch from './PropertySwitch.vue';
import type { PaginationUiModel } from './paginationModel';

const props = withDefaults(
	defineProps<{
		articles: ArticleUiModel[];
		showReset?: boolean;
		/** The visitor must sign in to get results: the empty list says so. */
		signInRequired?: boolean;
		heading?: string;
		asHeading?: boolean;
		viewHref?: string | null;
		view?: 'grid' | 'detail' | 'map';
		showList?: boolean;
		inDetail?: boolean;
		/** Chat panel open: hides the Ask button. */
		chat?: boolean;
		pageIndex?: number;
		pageSize?: number;
		totalCount?: number;
		/** Ids with a filled heart. `null`: cards have no heart. */
		favoriteIds?: string[] | null;
		/** Link template passed to Pagination. `{0}` is the page number. */
		hrefTemplate?: string;
		maxLinks?: number;
		/** Sort links (plain text + caret, opens a list). Empty hides the sort. */
		sortOptions?: { text: string; href: string; active?: boolean }[];
	}>(),
	{
		heading: '',
		asHeading: true,
		signInRequired: false,
		viewHref: null,
		view: 'grid',
		showList: true,
		inDetail: false,
		chat: false,
		pageIndex: 1,
		pageSize: 50,
		totalCount: 0,
		hrefTemplate: '',
		favoriteIds: null,
		maxLinks: undefined,
		sortOptions: () => [],
	},
);

const emit = defineEmits<{
	viewSwitch: [];
	signIn: [];
	chat: [];
	page: [pageIndex: number];
	/** A card heart was clicked: the wanted state. */
	favorite: [id: string, on: boolean];
}>();

const pagination = computed<PaginationUiModel>(() => ({
	pageIndex: props.pageIndex,
	pageSize: props.pageSize,
	totalCount: props.totalCount,
	hrefTemplate: props.hrefTemplate || undefined,
	maxLinks: props.maxLinks,
}));

const sortText = computed(
	() => props.sortOptions.find((option) => option.active)?.text || props.sortOptions[0]?.text || '',
);

// Close the sort dropdown when focus leaves it (click outside or tab away).
const sortEl = ref<HTMLDetailsElement | null>(null);

function onSortFocusOut(event: FocusEvent) {
	const next = event.relatedTarget as Node | null;
	if (sortEl.value && next && sortEl.value.contains(next)) return;
	if (sortEl.value) sortEl.value.open = false;
}

function resetFilters() {
	emitBus('reset.filter');
}
</script>
