<template>
	<div v-if="title" class="detail-title">
		<h1 v-if="title" class="h4">{{ title }}</h1>
		<sup v-if="subtitle">{{ subtitle }}</sup>
	</div>
</template>

<script setup lang="ts">
defineProps<{
	title?: string | null;
	subtitle?: string | null;
}>();
</script>
