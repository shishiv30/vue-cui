<template>
	<section v-if="model" class="detail-body-description property-detail-description f6 text-gray">
		<template v-if="model">{{ model.text }}</template>
	</section>
</template>

<script setup lang="ts">
import type { DetailParagraph } from './detailModel';

defineProps<{
	model?: DetailParagraph | null;
}>();
</script>
