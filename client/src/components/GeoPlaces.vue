<template>
	<GeoSection
		class="geo-places"
		:loading="loading"
		:has-content="!!model?.length"
		@visible="emit('visible')"
	>
		<h2 class="f4 text-bold">Nearby places</h2>
		<div v-tab="0" class="flex wrap">
			<button
				v-for="(place, index) in model"
				:key="place.title"
				type="button"
				class="btn small pill default"
				:data-target="`place-${index}`"
			>
				{{ place.title }}
			</button>
		</div>
		<List
			v-for="(place, index) in model"
			:key="place.title"
			:data-id="`place-${index}`"
			:model="place.list"
		/>
	</GeoSection>
</template>

<script setup lang="ts">
import List from './List.vue';
import GeoSection from './GeoSection.vue';
import tab from '../directives/tab';
import type { ListUiModel } from './listModel';

/** Places (POI) near a geo. `visible`: see GeoSection. */
defineProps<{
	model?: { title: string; list: ListUiModel }[] | null;
	loading?: boolean;
}>();
const emit = defineEmits<{ visible: [] }>();
const vTab = tab;
</script>
