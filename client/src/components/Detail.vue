<template>
	<section class="detail" id="detail">
		<div class="detail-body grid grid-xs-1">
			<a v-if="closeHref" class="detail-close btn" :href="closeHref" aria-label="Close">
				<i class="icon-close" aria-hidden="true"></i>
			</a>
			<DetailTitle :title="model?.title" :subtitle="model?.subtitle" />
			<DetailBodyTags :model="model?.tags" />
			<DetailBodySlider :model="model?.album" />
			<DetailBodyDescription :model="model?.paragraph" />
			<DetailBodyFacts :model="model?.record" />
			<DetailBodyOpenHouses :model="model?.openHouses" />
			<DetailBodyTimeline :model="model?.timeline" />
			<GeoSchools
				heading="Schools that serve this home"
				:model="geo?.schools.model"
				:loading="geoLoading('schools')"
				@visible="emit('section', 'schools')"
			/>
			<GeoPlaces
				:model="geo?.places.model"
				:loading="geoLoading('places')"
				@visible="emit('section', 'places')"
			/>
			<GeoMarket
				:model="geo?.market.model"
				:loading="geoLoading('market')"
				@visible="emit('section', 'market')"
			/>
			<Faq :items="geo?.market.model?.faq" />
			<GeoHomes
				heading="Nearby homes for sale"
				:model="geo?.forSale.model"
				:loading="geoLoading('forSale')"
				@visible="emit('section', 'forSale')"
			/>
			<GeoHomes
				class="geo-homes-sold"
				heading="Recently sold nearby"
				:model="geo?.sold.model"
				:loading="geoLoading('sold')"
				@visible="emit('section', 'sold')"
			/>
		</div>
	</section>
</template>

<script setup lang="ts">
import DetailTitle from './DetailTitle.vue';
import DetailBodyDescription from './DetailBodyDescription.vue';
import DetailBodyFacts from './DetailBodyFacts.vue';
import DetailBodyOpenHouses from './DetailBodyOpenHouses.vue';
import DetailBodySlider from './DetailBodySlider.vue';
import DetailBodyTags from './DetailBodyTags.vue';
import DetailBodyTimeline from './DetailBodyTimeline.vue';
import GeoSchools from './GeoSchools.vue';
import GeoPlaces from './GeoPlaces.vue';
import GeoHomes from './GeoHomes.vue';
import Faq from './Faq.vue';
import GeoMarket from './GeoMarket.vue';
import type { GeoSection, GeoSectionView } from '../store';
import type { PropertyDetailModel } from './detailModel';

const props = defineProps<{
	model: PropertyDetailModel | null;
	closeHref?: string;
	/** Geo sections below the fold, each loaded when it scrolls into view (`section` event). */
	geo?: GeoSectionView | null;
}>();
const emit = defineEmits<{ section: [GeoSection] }>();

function geoLoading(section: GeoSection) {
	return !!props.geo?.[section].loading;
}
</script>
