<template>
	<div v-if="title" class="detail-title">
		<h1 v-if="title" class="h4">{{ title }}</h1>
		<sup v-if="subtitle">{{ subtitle }}</sup>
		<div v-if="$slots.actions" class="detail-actions"><slot name="actions" /></div>
	</div>
	<div v-if="summary" class="detail-summary">
			<div>
				<b class="f3 text-bold"
					>{{ summary.price }}<small v-if="summary.unit" class="f6">{{
						summary.unit
					}}</small></b
				>
				<p v-if="summary.note" class="f7">{{ summary.note }}</p>
			</div>
			<div v-for="fact in summary.facts" :key="fact.label">
				<b  class="f3 text-bold">{{ fact.value }}</b>
				<p class="f7">{{ fact.label }}</p>
			</div>
		</div>
</template>

<script setup lang="ts">
import type { DetailSummary } from './detailModel';

defineProps<{
	title?: string | null;
	subtitle?: string | null;
	summary?: DetailSummary | null;
}>();
</script>
