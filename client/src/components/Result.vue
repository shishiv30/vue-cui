<template>
	<section class="result">
		<!-- One h1 per page: the open listing's title wins, so the heading steps down to text. -->
		<div class="result-title">
			<component :is="asHeading ? 'h1' : 'h2'" v-if="heading" class="f4 text-bold">
				{{ heading }}
			</component>
			<details v-if="sortOptions.length" class="result-sort">
				<summary>{{ sortText }}</summary>
				<ul>
					<li v-for="option in sortOptions" :key="option.href">
						<a :href="option.href" :class="{ active: option.active }">{{ option.text }}</a>
					</li>
				</ul>
			</details>
			<button
				v-if="inDetail && markerCount"
				class="btn small"
				type="button"
				@click="emit('toggleDetailMap')"
			>
				<i :class="detailMap ? 'icon-list' : 'icon-map'" aria-hidden="true"></i>
				{{ detailMap ? 'List' : 'Map' }}
			</button>
			<a v-else-if="!inDetail && viewHref" class="btn small" :href="viewHref">
				<i :class="view === 'map' ? 'icon-list' : 'icon-map'" aria-hidden="true"></i>
				{{ view === 'map' ? 'List' : 'Map' }}
			</a>
			<button v-if="!chat" class="btn small" type="button" @click="emit('chat')">
				<i class="icon-comment" aria-hidden="true"></i>
				Ask
			</button>
		</div>
		<div v-show="showList" class="result-list">
			<p v-if="!articles.length" class="result-empty">
				No homes match this search.
				<a v-if="showReset" href="" @click.prevent="resetFilters">Reset filters</a>
			</p>
			<ul v-else>
				<li
					v-for="(article, index) in articles"
					:key="article.id || index"
					class="item"
					@mouseenter="emitPhase('hover.result', [article.id ?? null])"
					@mouseleave="emitPhase('hover.result', [null])"
				>
					<Article :model="{ fallbackImg: '/images/n_a.svg', ...article }" slider />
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
import { computed } from 'vue';
import { emit as emitPhase } from '../../js/core/event.js';
import Article from './Article.vue';
import type { ArticleUiModel } from './articleModel';
import Pagination from './Pagination.vue';
import type { PaginationUiModel } from './paginationModel';

const props = withDefaults(
	defineProps<{
		articles: ArticleUiModel[];
		showReset?: boolean;
		heading?: string;
		asHeading?: boolean;
		inDetail?: boolean;
		detailMap?: boolean;
		markerCount?: number;
		viewHref?: string | null;
		view?: 'grid' | 'detail' | 'map';
		showList?: boolean;
		/** Chat panel open: hides the Ask button. */
		chat?: boolean;
		pageIndex?: number;
		pageSize?: number;
		totalCount?: number;
		/** Link template passed to Pagination. `{0}` is the page number. */
		hrefTemplate?: string;
		maxLinks?: number;
		/** Sort links (plain text + caret, opens a list). Empty hides the sort. */
		sortOptions?: { text: string; href: string; active?: boolean }[];
	}>(),
	{
		heading: '',
		asHeading: true,
		inDetail: false,
		detailMap: false,
		markerCount: 0,
		viewHref: null,
		view: 'grid',
		showList: true,
		chat: false,
		pageIndex: 1,
		pageSize: 50,
		totalCount: 0,
		hrefTemplate: '',
		maxLinks: undefined,
		sortOptions: () => [],
	},
);

const emit = defineEmits<{
	toggleDetailMap: [];
	chat: [];
	page: [pageIndex: number];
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

function resetFilters() {
	emitPhase('reset.filter');
}
</script>
