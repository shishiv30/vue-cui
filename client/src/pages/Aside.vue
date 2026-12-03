<template>
	<aside
		v-if="
			nearby.length ||
			geo.market.loading ||
			geo.market.model ||
			geo.schools.loading ||
			geo.schools.model
		"
		class="geo-info fixed"
	>
		<LinkGroups :groups="nearby" />
		<GeoMarket
			:model="geo.market.model"
			:loading="geo.market.loading"
			@visible="emit('section', 'market')"
		/>
		<Faq :items="geo.market.model?.faq" />
		<GeoSchools
			heading="Top-rated public schools"
			:model="geo.schools.model"
			:loading="geo.schools.loading"
			@visible="emit('section', 'schools')"
		/>
	</aside>
</template>

<script setup lang="ts">
import Faq from '../components/Faq.vue';
import GeoMarket from '../components/GeoMarket.vue';
import GeoSchools from '../components/GeoSchools.vue';
import LinkGroups from './LinkGroups.vue';
import type { GeoSection, GeoSectionView, LinkGroup } from '../store';

/** Search-page aside: market, nearby links and top-rated schools, each geo section lazy. */
defineProps<{
	nearby: LinkGroup[];
	geo: GeoSectionView;
}>();
const emit = defineEmits<{ section: [GeoSection] }>();
</script>
