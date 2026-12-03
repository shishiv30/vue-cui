<template>
	<section
		v-if="loading || hasContent"
		v-inview="loading ? onVisible : undefined"
		class="geo-section grid grid-xs-1"
		:class="{ loading: loading || !shown, reveal: revealing, grow: growing }"
		@animationend.self="onRevealed"
	>
		<slot v-if="hasContent && shown" />
	</section>
</template>

<script setup lang="ts">
import inview from '../directives/inview';
import { useSectionReveal } from './sectionReveal';

/**
 * Shell of a lazy geo section (GeoSchools, GeoPlaces, GeoMarket, GeoHomes). `visible` fires
 * once while loading, when the section nears the viewport. One fly-in at a time page-wide
 * (sectionReveal queue).
 */
const props = defineProps<{
	loading?: boolean;
	hasContent: boolean;
}>();
const emit = defineEmits<{ visible: [] }>();
const vInview = inview;
const { shown, revealing, growing, onRevealed } = useSectionReveal(
	() => props.loading,
	() => props.hasContent,
);
const onVisible = () => emit('visible');
</script>
