<template>
	<main id="main" role="main">
		<GeoCanvas @node-click="onNodeClick" />
	</main>
</template>

<script setup lang="ts">
import GeoCanvas from '../components/GeoCanvas.vue';
import type { GeoNodeClickEvent } from '../components/geoCanvasModel';

/** The canvas never navigates: listing and POI links open in a new tab here. */
function onNodeClick(e: GeoNodeClickEvent) {
	if (e.type === 'link' || e.type === 'poi') window.open(e.href, '_blank', 'noopener');
}
</script>
