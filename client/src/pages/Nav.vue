<template>
	<nav class="nav" aria-label="navigation">
		<Breadcrumb :geo="geo" prefix="property" />
		<button
			v-if="filters.length"
			type="button"
			class="btn small search-save"
			:class="{ saved }"
			:aria-pressed="saved"
			aria-label="Save search"
			@click="emit('save')"
		>
			{{ saved ? 'Saved' : 'Save' }}
		</button>
		<Filter
			v-if="filters.length"
			:model-value="modelValue"
			:data="filters"
			:tip="filterTip"
			main-filter="propertyStatus"
			@update:model-value="emit('update:modelValue', $event)"
			@change="emit('change')"
			@input="emit('change')"
		/>
	</nav>
</template>

<script setup lang="ts">
import Breadcrumb from '../components/Breadcrumb.vue';
import Filter from '../components/Filter.vue';
import type { GroupDropdownField, GroupDropdownValue } from '../components/groupDropdownModel';

/** Search bar: breadcrumb and the filter controls. */
defineProps<{
	geo: Record<string, unknown> | null;
	filters: GroupDropdownField[];
	modelValue: GroupDropdownValue;
	filterTip?: string;
	/** This search is saved. */
	saved?: boolean;
}>();

const emit = defineEmits<{
	'update:modelValue': [value: GroupDropdownValue];
	change: [];
	save: [];
}>();
</script>
