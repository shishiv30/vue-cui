<template>
	<div class="grid grid-xs-1">
		<template v-for="field in fields" :key="field.id">
			<Checkbox
				v-if="field.type === 'checkbox'"
				:data="[{ value: 'yes', text: field.label }]"
				:model-value="values[field.id] ? ['yes'] : []"
				@update:model-value="set(field.id, $event.length > 0)"
			/>
			<div v-else>
				<label :for="`${uid}-${field.id}`">{{ field.label }}</label>
				<div class="input" :class="{ 'has-error': errors[field.id] }">
					<input
						:id="`${uid}-${field.id}`"
						:type="field.type === 'email' ? 'email' : 'text'"
						:inputmode="field.type === 'number' ? 'numeric' : undefined"
						:value="values[field.id] ?? ''"
						:required="field.required"
						:aria-invalid="errors[field.id] ? 'true' : undefined"
						:aria-describedby="errors[field.id] ? `${uid}-${field.id}-error` : undefined"
						autocomplete="off"
						@input="set(field.id, ($event.target as HTMLInputElement).value)"
					/>
					<p v-if="errors[field.id]" :id="`${uid}-${field.id}-error`" class="input-error">
						{{ errors[field.id] }}
					</p>
				</div>
			</div>
		</template>
	</div>
</template>

<script setup lang="ts">
import { computed, reactive, useId } from 'vue';
import Checkbox from '../../components/Checkbox.vue';
import { isEmail } from '../../../../helpers/validate';
import type { StepEmits, StepExpose, StepModel } from './stepModel';

type Field = {
	id: string;
	label: string;
	type?: 'number' | 'email' | 'checkbox';
	required?: boolean;
};

const props = defineProps<{ model: StepModel }>();
const emit = defineEmits<StepEmits>();

const uid = useId();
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
	if (!value) return required ? 'Required.' : '';
	if (type === 'email' && !isEmail(value)) return 'Invalid email.';
	if (type === 'number' && !(Number(value) > 0)) return 'Enter a number.';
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
