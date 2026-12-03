<template>
	<div v-if="model" class="detail-body-slider">
		<Slider v-if="model" :model="slider" />
	</div>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import Slider from './Slider.vue';
import type { SliderUiModel } from './sliderModel';

const props = defineProps<{
	model?: SliderUiModel | null;
}>();

const slider = computed<SliderUiModel>(() => ({
	...(props.model ?? { images: [] }),
	className: 'property-slider',
}));
</script>
