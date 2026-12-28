<template>
	<div ref="rootEl" class="passcode">
		<label :for="id">{{ label }}</label>
		<div class="input passcode-field" :class="{ 'has-error': error }">
			<div class="passcode-box">
				<input
					:id="id"
					type="text"
					name="code"
					inputmode="numeric"
					autocomplete="one-time-code"
					maxlength="6"
					:value="model"
					:aria-invalid="error ? true : undefined"
					:aria-describedby="error ? `${id}-error` : undefined"
					@input="onInput"
					@paste="onPaste"
					@focus="moveToEnd"
					@click="moveToEnd"
				/>
				<span class="passcode-cells" aria-hidden="true">
					<span
						v-for="(digit, index) in digits"
						:key="index"
						class="passcode-cell"
						:class="{ filled: digit, current: index === currentIndex }"
						>{{ digit }}</span
					>
				</span>
			</div>
			<p v-if="error" :id="`${id}-error`" class="input-error" role="alert">{{ error }}</p>
		</div>
		<button
			v-if="lockKey"
			type="button"
			class="link passcode-resend"
			:disabled="disabled || seconds > 0"
			@click="onResend"
		>
			{{ seconds > 0 ? `Send again in ${seconds}s` : 'Send again' }}
		</button>
	</div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, useId, watch } from 'vue';
import { emitPhase } from './emitPhase';
import { getSendLockSeconds } from '../utils/sendLock';

const LENGTH = 6;

const props = withDefaults(
	defineProps<{
		label?: string;
		/** Shown under the field. */
		error?: string;
		/** Phone number or email the code went to. Set it to show "Send again". */
		lockKey?: string;
		/** Disables "Send again" only. */
		disabled?: boolean;
	}>(),
	{ label: '6-digit code', error: undefined, lockKey: undefined },
);
const emit = defineEmits<{ resend: [] }>();
const model = defineModel<string>({ default: '' });
const id = useId();

const rootEl = ref<HTMLElement | null>(null);
const seconds = ref(0);
let timer: ReturnType<typeof setInterval> | undefined;

const digits = computed(() => Array.from({ length: LENGTH }, (_, i) => model.value[i] ?? ''));
const currentIndex = computed(() => Math.min(model.value.length, LENGTH - 1));

const getDigits = (text: string) => text.replace(/\D/g, '');

function setValue(input: HTMLInputElement, text: string) {
	const value = getDigits(text).slice(0, LENGTH);
	// Also when the model does not change: the field must not keep a stripped character.
	input.value = value;
	model.value = value;
}

function onInput(event: Event) {
	const input = event.target as HTMLInputElement;
	setValue(input, input.value);
}

/** Before `maxlength` cuts the text: "123 456" must give 123456. */
function onPaste(event: ClipboardEvent) {
	event.preventDefault();
	const input = event.target as HTMLInputElement;
	const pasted = getDigits(event.clipboardData?.getData('text') ?? '');
	if (!pasted) return;
	const { value, selectionStart, selectionEnd } = input;
	// A whole code replaces what is there.
	setValue(
		input,
		pasted.length >= LENGTH
			? pasted
			: value.slice(0, selectionStart ?? value.length) +
					pasted +
					value.slice(selectionEnd ?? value.length),
	);
}

/** The caret is not visible, so typing always continues at the end. */
function moveToEnd(event: Event) {
	const input = event.target as HTMLInputElement;
	input.setSelectionRange(input.value.length, input.value.length);
}

function readLock() {
	seconds.value = props.lockKey ? getSendLockSeconds(props.lockKey) : 0;
}

function onResend() {
	// Another tab may have sent since the last tick.
	readLock();
	if (!seconds.value) emit('resend');
}

// `disabled` ending is often a send that just finished.
watch(() => [props.lockKey, props.disabled], readLock);

onMounted(() => {
	emitPhase('init', 'passcode', rootEl.value);
	emitPhase('initialed', 'passcode', rootEl.value);
	emitPhase('load', 'passcode', rootEl.value);
	emitPhase('loaded', 'passcode', rootEl.value);
	emitPhase('render', 'passcode', rootEl.value);
	readLock();
	timer = setInterval(readLock, 1000);
	emitPhase('rendered', 'passcode', rootEl.value);
});

onBeforeUnmount(() => {
	emitPhase('destroy', 'passcode', rootEl.value);
	clearInterval(timer);
	emitPhase('destroyed', 'passcode', rootEl.value);
});
</script>
