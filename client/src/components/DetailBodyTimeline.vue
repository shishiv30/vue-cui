<template>
	<section v-if="model" class="detail-body-timeline">
		<div v-if="model" class="grid grid-xs-1">
			<h2 v-if="model.heading" class="f4">{{ model.heading }}</h2>
			<div v-if="model.intro">{{ model.intro }}</div>
			<ul class="section-timeline">
				<template v-for="(entry, index) in model.entries" :key="index">
					<li v-if="entry.type === 'title'" class="title">
						<b>{{ entry.label }}</b>
					</li>
					<li v-else class="desc">
						<span class="date">{{ entry.date }}</span>
						<span class="status">{{ entry.text }}</span>
						<span class="price">{{ entry.price || '—' }}</span>
					</li>
				</template>
			</ul>
		</div>
	</section>
</template>

<script setup lang="ts">
import type { DetailTimeline } from './detailModel';

defineProps<{
	model?: DetailTimeline | null;
}>();
</script>
