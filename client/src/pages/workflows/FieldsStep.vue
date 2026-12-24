<template>
	<div class="grid grid-xs-1">
		<template v-for="field in fields" :key="field.id">
			<Checkbox
				v-if="field.type === 'checkbox'"
				:data="[{ value: 'yes', text: field.label }]"
				:model-value="values[field.id] ? ['yes'] : []"
				@update:model-value="set(field.id, $event.length > 0)"
			/>
			<FormField
				v-else
				:label="field.label"
				:type="field.type === 'email' ? 'email' : 'text'"
				:inputmode="field.type === 'number' ? 'numeric' : undefined"
				:required="field.required"
				autocomplete="off"
				:error="errors[field.id]"
				:model-value="String(values[field.id] ?? '')"
				@update:model-value="set(field.id, $event)"
			/>
		</template>
	</div>
</template>

<script setup lang="ts">
import { computed, reactive } from 'vue';
import Checkbox from '../../components/Checkbox.vue';
import { isEmail } from '../../../../helpers/validate';
import FormField from '../FormField.vue';
import { FIELD_TEXT } from '../formText';
import type { StepEmits, StepExpose, StepModel } from './stepModel';

type Field = {
	id: string;
	label: string;
	type?: 'number' | 'email' | 'checkbox';
	required?: boolean;
};

const props = defineProps<{ model: StepModel }>();
const emit = defineEmits<StepEmits>();

const fields = computed(() => props.model.data.fields as Field[]);
const values = reactive<Record<string, string | boolean>>({
	...(props.model.value as Record<string, string | boolean> | undefined),
});
const errors = reactive<Record<string, string>>({});

function set(id: string, value: string | boolean) {
	values[id] = value;
	delete errors[id];
	emit('change', { ...values });
}

function errorOf({ type, required }: Field, value: string) {
	if (!value) return required ? FIELD_TEXT.required : '';
	if (type === 'email' && !isEmail(value)) return FIELD_TEXT.email;
	if (type === 'number' && !(Number(value) > 0)) return FIELD_TEXT.number;
	return '';
}

defineExpose<StepExpose>({
	submit() {
		let valid = true;
		for (const field of fields.value) {
			if (field.type === 'checkbox') continue;
			const error = errorOf(field, String(values[field.id] ?? '').trim());
			if (error) valid = false;
			errors[field.id] = error;
		}
		if (valid) emit('next', { ...values });
		return valid;
	},
});
</script>
