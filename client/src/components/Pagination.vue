<template>
	<nav v-if="pageCount > 1" ref="rootEl" class="pagination" aria-label="Pagination">
		<component
			:is="stepTag(current - 1)"
			class="pagination-step"
			aria-label="Previous page"
			:href="stepHref(current - 1)"
			:type="stepTag(current - 1) === 'button' ? 'button' : undefined"
			:disabled="current <= 1 || undefined"
			@click="onStep(current - 1, $event)"
		>
			<i class="icon-angle-left"></i>
		</component>
		<template
			v-for="(item, index) in items"
			:key="item.type === 'page' ? item.page : `gap-${index}`"
		>
			<span v-if="item.type === 'ellipsis'" class="pagination-ellipsis" aria-hidden="true">…</span>
			<a
				v-else-if="hrefTemplate"
				class="pagination-page"
				:class="{ active: item.page === current }"
				:href="pageHref(item.page)"
				:aria-label="`Page ${item.page}`"
				:aria-current="item.page === current ? 'page' : undefined"
				@click="onPageLink(item.page, $event)"
			>
				{{ item.page }}
			</a>
			<button
				v-else
				type="button"
				class="pagination-page"
				:class="{ active: item.page === current }"
				:aria-label="`Page ${item.page}`"
				:aria-current="item.page === current ? 'page' : undefined"
				@click="go(item.page)"
			>
				{{ item.page }}
			</button>
		</template>
		<component
			:is="stepTag(current + 1)"
			class="pagination-step"
			aria-label="Next page"
			:href="stepHref(current + 1)"
			:type="stepTag(current + 1) === 'button' ? 'button' : undefined"
			:disabled="current >= pageCount || undefined"
			@click="onStep(current + 1, $event)"
		>
			<i class="icon-angle-right"></i>
		</component>
	</nav>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue';
import { emitPhase } from './emitPhase';
import {
	DEFAULT_MAX_LINKS,
	pageCountOf,
	paginationHref,
	paginationItems,
	type PaginationUiModel,
} from './paginationModel';

const props = defineProps<{
	model: PaginationUiModel;
}>();

const emit = defineEmits<{
	/** Fires with the 1-based page the user chose. */
	change: [pageIndex: number];
}>();

const rootEl = ref<HTMLElement | null>(null);

const pageCount = computed(() => pageCountOf(props.model.pageSize, props.model.totalCount));
const current = computed(() => {
	const index = props.model.pageIndex;
	if (index < 1) {
		return 1;
	}
	const count = pageCount.value;
	return count > 0 && index > count ? count : index;
});
const hrefTemplate = computed(() => props.model.hrefTemplate || '');
const items = computed(() =>
	paginationItems(current.value, pageCount.value, props.model.maxLinks ?? DEFAULT_MAX_LINKS),
);

function pageHref(page: number) {
	return paginationHref(hrefTemplate.value, page);
}

function canGo(page: number) {
	return page >= 1 && page <= pageCount.value && page !== current.value;
}

function stepTag(page: number) {
	return hrefTemplate.value && canGo(page) ? 'a' : 'button';
}

function stepHref(page: number) {
	return stepTag(page) === 'a' ? pageHref(page) : undefined;
}

function go(page: number) {
	if (!canGo(page)) {
		return;
	}
	emit('change', page);
}

function onPageLink(page: number, event: MouseEvent) {
	if (page === current.value) {
		event.preventDefault();
	}
}

function onStep(page: number, event: MouseEvent) {
	if (!canGo(page)) {
		event.preventDefault();
		return;
	}
	if (!hrefTemplate.value) {
		go(page);
	}
}

onMounted(() => {
	emitPhase('init', 'pagination', rootEl.value);
	emitPhase('initialed', 'pagination', rootEl.value);
	emitPhase('load', 'pagination', rootEl.value);
	emitPhase('loaded', 'pagination', rootEl.value);
	emitPhase('render', 'pagination', rootEl.value);
	emitPhase('rendered', 'pagination', rootEl.value);
});

onBeforeUnmount(() => {
	emitPhase('destroy', 'pagination', rootEl.value);
	emitPhase('destroyed', 'pagination', rootEl.value);
});
</script>
