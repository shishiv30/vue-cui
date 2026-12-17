<template>
	<a v-if="showMap && mapHref" class="btn small property-switch" :href="mapHref" @click="emit('map')">
		<i class="icon-map" aria-hidden="true"></i>
		Map
	</a>
	<button v-else-if="showMap" class="btn small property-switch" type="button" @click="emit('map')">
		<i class="icon-map" aria-hidden="true"></i>
		Map
	</button>
	<button v-if="showChat" class="btn small property-switch" type="button" @click="emit('chat')">
		<i class="icon-comment" aria-hidden="true"></i>
		Ask
	</button>
</template>

<script setup lang="ts">
import { computed } from 'vue';

// Map and Ask buttons, shared by the search heading (Result) and the listing heading (Detail).
// grid: Map + Ask. chat: Map. map: Ask. `mapHref` makes Map a link; `hasMap` hides it with no pins.
const props = withDefaults(
	defineProps<{
		view?: 'grid' | 'chat' | 'map';
		hasMap?: boolean;
		mapHref?: string | null;
	}>(),
	{ view: 'grid', hasMap: true, mapHref: null },
);

const emit = defineEmits<{
	map: [];
	chat: [];
}>();

const showMap = computed(() => props.hasMap && props.view !== 'map');
const showChat = computed(() => props.view !== 'chat');
</script>
