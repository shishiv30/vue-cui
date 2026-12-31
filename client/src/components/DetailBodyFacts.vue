<template>
	<section v-if="model" class="detail-body-facts">
		<template v-if="model">
			<h2 v-if="model.heading" class="f4">{{ model.heading }}</h2>
			<ul class="list-dict">
				<li v-for="(attr, index) in model.items" :key="index">
					<abbr v-if="attr.key" class="key" :title="attr.desc">{{ attr.key }}</abbr>
					<template v-if="attr.value">
						<a
							v-if="/^http/i.test(String(attr.value))"
							class="value link"
							:class="attr.className"
							:href="String(attr.value)"
							target="_blank"
							rel="noindex noreferrer"
						>
							click here
						</a>
						<span v-else class="value" :class="attr.className">{{ attr.value }}</span>
					</template>
				</li>
			</ul>
		</template>
	</section>
</template>

<script setup lang="ts">
import type { DetailRecord } from './detailModel';

defineProps<{
	model?: DetailRecord | null;
}>();
</script>
