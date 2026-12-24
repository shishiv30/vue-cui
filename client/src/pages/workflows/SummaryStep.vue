<template>
	<dl class="dict">
		<template v-for="row in rows" :key="row.label">
			<dt>{{ row.label }}</dt>
			<dd>{{ row.value }}</dd>
		</template>
	</dl>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import type { StepEmits, StepExpose, StepModel } from './stepModel';

type Row = { label: string; step: string; field?: string };

/** Read-only list of earlier answers. A step that was not on the path is left out. */
const props = defineProps<{ model: StepModel }>();
const emit = defineEmits<StepEmits>();

const rows = computed(() =>
	(props.model.data.rows as Row[]).flatMap(({ label, step, field }) => {
		const answer = props.model.answers[step];
		const value = field ? (answer as Record<string, unknown> | undefined)?.[field] : answer;
		return value ? [{ label, value: String(value) }] : [];
	}),
);

defineExpose<StepExpose>({
	submit() {
		emit('next', undefined);
		return true;
	},
});
</script>
