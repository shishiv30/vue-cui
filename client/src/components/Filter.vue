<template>
	<div class="filter">
		<button
			v-if="tip"
			v-tooltip.bottom.manual="tip"
			class="btn small filter-reset"
			type="button"
			@click="onReset"
			@tip-click="onReset"
		>
			<i class="icon-refresh" aria-hidden="true"></i>
			Reset
		</button>
		<GroupDropdown
			ref="dropdown"
			v-model="model"
			:data="data"
			align="right"
			:main-filter="mainFilter"
			@change="onChange"
			@input="onInput"
		/>
	</div>
</template>

<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue';
import { off, on } from '../../js/core/event.js';
import vTooltip from '../directives/tooltip';
import GroupDropdown from './GroupDropdown.vue';
import type { GroupDropdownField, GroupDropdownValue } from './groupdropdownModel';

defineProps<{
	data: GroupDropdownField[];
	/** Shows a Reset button first, with this clickable tip below it. Empty hides both. */
	tip?: string;
	/** Field id whose chosen option names the Filter button, e.g. `propertyStatus`. */
	mainFilter?: string;
}>();

const model = defineModel<GroupDropdownValue>({ default: () => ({}) });

const emit = defineEmits<{
	change: [value: GroupDropdownValue];
	input: [value: GroupDropdownValue];
}>();

const dropdown = ref<{ resetAll: () => void } | null>(null);

function onChange(value: GroupDropdownValue) {
	emit('change', value);
}

function onInput(value: GroupDropdownValue) {
	emit('input', value);
}

function onReset() {
	dropdown.value?.resetAll();
}

onMounted(() => {
	on('reset.filter', onReset);
});

onBeforeUnmount(() => {
	off('reset.filter');
});
</script>
