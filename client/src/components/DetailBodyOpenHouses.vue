<template>
	<div v-if="model" class="detail-body-open-houses grid grid-xs-1">
		<h2 v-if="model.heading" class="f4">{{ model.heading }}</h2>
		<div class="open-house-days-wrap">
			<ul ref="listRef" class="open-house-days">
				<li
					v-for="day in days"
					:key="day.key"
					class="open-house-day"
					:class="{ openhouse: day.openHouse, selected: day.key === selectedKey }"
					@click="selectedKey = day.key"
				>
					<span class="open-house-weekday">{{ day.weekday }}</span>
					<strong class="open-house-date">{{ day.label }}</strong>
					<span v-if="day.openHouse" class="tag openhouse">Open House</span>
					<span v-if="day.openHouse && day.time" class="open-house-time">{{ day.time }}</span>
				</li>
			</ul>
			<button
				type="button"
				class="open-house-shifter prev"
				aria-label="Previous days"
				@click="shift(-1)"
			>
				<i class="icon-angle-left"></i>
			</button>
			<button
				type="button"
				class="open-house-shifter next"
				aria-label="Next days"
				@click="shift(1)"
			>
				<i class="icon-angle-right"></i>
			</button>
		</div>
	</div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue';
import type { DetailOpenHouses } from './detailModel';

const DAY_COUNT = 14;
const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

const props = defineProps<{
	model?: DetailOpenHouses | null;
}>();

const listRef = ref<HTMLElement | null>(null);
const selectedKey = ref('');

function dayKey(date: Date) {
	return `${date.getFullYear()}-${date.getMonth() + 1}-${date.getDate()}`;
}

function parseDate(value?: string) {
	if (!value) {
		return null;
	}
	const date = new Date(value);
	return Number.isNaN(date.getTime()) ? null : date;
}

// Open houses by day key -> time text. Real open house days get the `openhouse` tag.
const openHouseMap = computed(() => {
	const map = new Map<string, string>();
	(props.model?.items || []).forEach((row) => {
		const date = parseDate(row.startDate);
		if (!date) {
			return;
		}
		const time = [row.startTime, row.endTime].filter(Boolean).join(' - ');
		map.set(dayKey(date), time);
	});
	return map;
});

// Next 14 days from today; open house days are tagged.
const days = computed(() => {
	const today = new Date();
	return Array.from({ length: DAY_COUNT }, (_, index) => {
		const date = new Date(today.getFullYear(), today.getMonth(), today.getDate() + index);
		const key = dayKey(date);
		return {
			key,
			weekday: WEEKDAYS[date.getDay()],
			label: `${MONTHS[date.getMonth()]} ${date.getDate()}`,
			openHouse: openHouseMap.value.has(key),
			time: openHouseMap.value.get(key) || '',
		};
	});
});

function shift(direction: number) {
	const el = listRef.value;
	if (el) {
		el.scrollBy({ left: direction * el.clientWidth * 0.8, behavior: 'smooth' });
	}
}
</script>
