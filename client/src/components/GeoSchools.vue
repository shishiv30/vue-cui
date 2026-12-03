<template>
	<GeoSection
		class="geo-schools"
		:loading="loading"
		:has-content="!!model"
		@visible="emit('visible')"
	>
		<h2 class="f4 text-bold">{{ heading }}</h2>
		<List :model="model!" />
	</GeoSection>
</template>

<script setup lang="ts">
import List from './List.vue';
import GeoSection from './GeoSection.vue';
import type { ListUiModel } from './listModel';

/** Schools of a geo. `visible`: see GeoSection. */
withDefaults(
	defineProps<{
		model?: ListUiModel | null;
		loading?: boolean;
		heading?: string;
	}>(),
	{ heading: 'Schools nearby' },
);
const emit = defineEmits<{ visible: [] }>();
</script>
