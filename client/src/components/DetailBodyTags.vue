<template>
	<div v-if="model" class="detail-body-tags filter">
		<template v-if="model">
			<span class="f7">Tags</span>
			<span v-for="(tag, index) in model.items" :key="index" class="attr" :class="tag.className">
				<i v-if="tag.icon" :class="tag.icon"></i>{{ tag.text ?? tag.value }}
			</span>
		</template>
	</div>
</template>

<script setup lang="ts">
import type { DetailTags } from './detailModel';

defineProps<{
	model?: DetailTags | null;
}>();
</script>
