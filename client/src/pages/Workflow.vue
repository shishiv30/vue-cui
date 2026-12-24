<template>
	<div class="page-workflow">
		<PageHeader :model="header" />
		<main v-if="flow" class="fixed fixed-max-xs grid grid-xs-1">
			<WorkflowRun :id="id" :flow="flow" />
		</main>
		<PageFooter v-if="footer" :model="footer" />
	</div>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import { useRoute } from 'vue-router';
import { usePropertyStore } from '../store';
import PageHeader from '../components/PageHeader.vue';
import { usePageHeader } from './usePageHeader';
import PageFooter from './PageFooter.vue';
import WorkflowRun from './WorkflowRun.vue';
import valuationDemo from './workflows/valuation-demo';
import miniDemo from './workflows/mini-demo';

/** The workflow page: header and footer around the running flow, when the id is one. */
const store = usePropertyStore();
const header = usePageHeader();
const footer = computed(() => store.footer);

const id = String(useRoute().params.id);
const flows = { 'valuation-demo': valuationDemo, 'mini-demo': miniDemo };
const flow = flows[id as keyof typeof flows];
</script>
