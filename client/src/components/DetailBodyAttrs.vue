<template>
	<div v-if="model" class="detail-body-attrs filter">
		<template v-if="model">
			<span class="f7">Tags</span>
			<span v-for="(attr, index) in model.items" :key="index" class="attr" :class="attr.className">
				<i v-if="attr.icon" :class="attr.icon"></i>{{ attr.text ?? attr.value }}
			</span>
		</template>
	</div>
</template>

<script setup lang="ts">
import type { DetailAttrs } from './detailModel';

defineProps<{
	model?: DetailAttrs | null;
}>();
</script>
