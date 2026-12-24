<template>
	<div :data-invalid="error ? '' : undefined">
		<Radio v-model="choice" :data="options" :label="String(model.data.label ?? '')" />
		<p v-if="error" class="workflow-error" role="alert">{{ error }}</p>
	</div>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import Radio from '../../components/Radio.vue';
import type { FormEnumOption } from '../../components/formEnumOption';
import type { StepEmits, StepExpose, StepModel } from './stepModel';

const props = defineProps<{ model: StepModel }>();
const emit = defineEmits<StepEmits>();

const options = computed(() => props.model.data.options as FormEnumOption[]);
const choice = ref(String(props.model.value ?? ''));
const error = ref('');

watch(choice, (value) => {
	error.value = '';
	emit('change', value);
});

defineExpose<StepExpose>({
	submit() {
		if (!choice.value) {
			error.value = 'Choose one.';
			return false;
		}
		emit('next', choice.value);
		return true;
	},
});
</script>
