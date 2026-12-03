<template>
	<GeoSection
		class="geo-homes"
		:loading="loading"
		:has-content="!!model?.length"
		@visible="emit('visible')"
	>
		<h2 class="f4 text-bold">{{ heading }}</h2>
		<Shifter :model="shifter">
			<template #default="{ item }">
				<Article :model="item as ArticleUiModel" no-slider />
			</template>
		</Shifter>
	</GeoSection>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import Article from './Article.vue';
import Shifter from './Shifter.vue';
import GeoSection from './GeoSection.vue';
import type { ArticleUiModel } from './articleModel';

/** Homes near a geo (for sale or sold). `visible`: see GeoSection. */
const props = defineProps<{
	heading: string;
	model?: ArticleUiModel[] | null;
	loading?: boolean;
}>();
const emit = defineEmits<{ visible: [] }>();
const shifter = computed(() => ({ items: props.model || [], className: 'cards' }));
</script>
