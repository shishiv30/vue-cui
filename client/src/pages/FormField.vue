<template>
	<div>
		<label :for="id">{{ label }}</label>
		<div class="input" :class="{ 'has-error': error }">
			<input
				v-bind="$attrs"
				:id="id"
				:value="model"
				:aria-invalid="error ? true : undefined"
				:aria-describedby="error ? `${id}-error` : undefined"
				@input="model = ($event.target as HTMLInputElement).value"
			/>
			<p v-if="error" :id="`${id}-error`" class="input-error" role="alert">{{ error }}</p>
		</div>
	</div>
</template>

<script setup lang="ts">
import { useId } from 'vue';

/** One labeled input of an app form; attributes go to the `<input>`. */
defineOptions({ inheritAttrs: false });
defineProps<{ label: string; error?: string }>();
const model = defineModel<string>({ default: '' });
const id = useId();
</script>
