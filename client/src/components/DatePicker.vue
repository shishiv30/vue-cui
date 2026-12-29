<template>
	<div
		ref="rootEl"
		class="datepicker"
		:class="[model.className, { open, disabled: model.disabled }]"
		@focusout="onFocusOut"
		@keydown.esc="onEscape"
	>
		<div v-if="model.label" class="datepicker-label" aria-hidden="true">{{ model.label }}</div>
		<button
			ref="triggerEl"
			type="button"
			class="btn default datepicker-trigger"
			aria-haspopup="dialog"
			:aria-expanded="open"
			:aria-label="`${label}: ${valueText || placeholder}`"
			:disabled="model.disabled"
			@click="open ? close() : show()"
		>
			<i class="icon-calendar" aria-hidden="true"></i>
			<span :class="{ 'datepicker-empty': !valueText }">{{ valueText || placeholder }}</span>
		</button>
		<input v-if="model.name" type="hidden" :name="model.name" :value="selected" />
		<template v-if="open">
			<div class="datepicker-mask" @click="close(true)"></div>
			<div class="datepicker-panel" role="dialog" :aria-label="label" tabindex="-1">
				<div class="datepicker-head">
					<button
						type="button"
						class="datepicker-nav"
						aria-label="Previous month"
						:aria-disabled="!canPrevious"
						@click="canPrevious && moveTo(addMonths(focused, -1))"
					>
						<i class="icon-angle-left" aria-hidden="true"></i>
					</button>
					<div :id="`${uid}-month`" class="datepicker-month" aria-live="polite">
						{{ dateText(focused, model.locale, { month: 'long', year: 'numeric' }) }}
					</div>
					<button
						type="button"
						class="datepicker-nav"
						aria-label="Next month"
						:aria-disabled="!canNext"
						@click="canNext && moveTo(addMonths(focused, 1))"
					>
						<i class="icon-angle-right" aria-hidden="true"></i>
					</button>
				</div>
				<table class="datepicker-grid" role="grid" :aria-labelledby="`${uid}-month`">
					<thead>
						<tr>
							<th v-for="day in weekDays" :key="day.long" scope="col" :abbr="day.long">
								{{ day.short }}
							</th>
						</tr>
					</thead>
					<tbody @keydown="onGridKey">
						<tr v-for="(week, row) in weeks" :key="row">
							<td
								v-for="(date, column) in week"
								:key="date || column"
								:aria-selected="date ? date === selected : undefined"
							>
								<button
									v-if="date"
									type="button"
									class="datepicker-day"
									:class="{
										selected: date === selected,
										today: date === today,
										disabled: isDateDisabled(date, model),
									}"
									:data-date="date"
									:tabindex="date === focused ? 0 : -1"
									:aria-label="dateText(date, model.locale, { dateStyle: 'full' })"
									:aria-current="date === today ? 'date' : undefined"
									:aria-disabled="isDateDisabled(date, model) || undefined"
									@click="pick(date)"
								>
									{{ Number(date.slice(8)) }}
								</button>
							</td>
						</tr>
					</tbody>
				</table>
			</div>
		</template>
	</div>
</template>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, useId, watch } from 'vue';
import { DATE_FORMAT, dateToString } from '../../../helpers/datetime';
import { emit as emitBus } from '../utils/event';
import { emitPhase } from './emitPhase';
import {
	addDays,
	addMonths,
	clampDate,
	dateText,
	isDateDisabled,
	localToday,
	monthGrid,
	parseDate,
	weekColumn,
	type DatePickerUiModel,
} from './datePickerModel';

const props = defineProps<{
	model: DatePickerUiModel;
}>();

const emit = defineEmits<{
	/** Fires with the chosen `YYYY-MM-DD` day. */
	change: [value: string];
}>();

const uid = useId();
const rootEl = ref<HTMLElement | null>(null);
const triggerEl = ref<HTMLButtonElement | null>(null);
const open = ref(false);
const selected = ref('');
/** The day with the tab stop. Its month is the one shown. Set on open, in the browser. */
const focused = ref('');
const today = ref('');

watch(
	() => props.model.value,
	(value) => (selected.value = parseDate(value) ? value! : ''),
	{ immediate: true },
);

const label = computed(() => props.model.label || 'Date');
const placeholder = computed(() => props.model.placeholder || 'Select date');
const valueText = computed(() => dateToString(selected.value, DATE_FORMAT));
const weekStart = computed(() => props.model.weekStart ?? 0);
const weeks = computed(() => monthGrid(focused.value, weekStart.value));
const weekDays = computed(() =>
	Array.from({ length: 7 }, (_, column) => {
		// 2023-01-01 is a Sunday.
		const date = addDays('2023-01-01', weekStart.value + column);
		return {
			short: dateText(date, props.model.locale, { weekday: 'short' }),
			long: dateText(date, props.model.locale, { weekday: 'long' }),
		};
	}),
);
const canPrevious = computed(
	() => !parseDate(props.model.min) || focused.value.slice(0, 7) > props.model.min!.slice(0, 7),
);
const canNext = computed(
	() => !parseDate(props.model.max) || focused.value.slice(0, 7) < props.model.max!.slice(0, 7),
);

function focusDay() {
	rootEl.value?.querySelector<HTMLElement>(`[data-date="${focused.value}"]`)?.focus();
}

function moveTo(date: string) {
	focused.value = clampDate(date, props.model.min, props.model.max);
}

async function show() {
	if (props.model.disabled || open.value) return;
	today.value = parseDate(props.model.today) ? props.model.today! : localToday();
	moveTo(selected.value || today.value);
	open.value = true;
	document.addEventListener('pointerdown', onDocumentPointer);
	emitBus('open.datepicker', [rootEl.value]);
	await nextTick();
	focusDay();
}

function close(refocus = false) {
	if (!open.value) return;
	open.value = false;
	document.removeEventListener('pointerdown', onDocumentPointer);
	if (refocus) triggerEl.value?.focus();
	emitBus('close.datepicker', [rootEl.value]);
}

function pick(date: string) {
	if (isDateDisabled(date, props.model)) return;
	if (date !== selected.value) {
		emitBus('change.datepicker', [rootEl.value, date]);
		selected.value = date;
		emit('change', date);
		emitBus('changed.datepicker', [rootEl.value, date]);
	}
	close(true);
}

async function onGridKey(event: KeyboardEvent) {
	const date = focused.value;
	const months = event.shiftKey ? 12 : 1;
	const moves: Record<string, () => string> = {
		ArrowLeft: () => addDays(date, -1),
		ArrowRight: () => addDays(date, 1),
		ArrowUp: () => addDays(date, -7),
		ArrowDown: () => addDays(date, 7),
		Home: () => addDays(date, -weekColumn(date, weekStart.value)),
		End: () => addDays(date, 6 - weekColumn(date, weekStart.value)),
		PageUp: () => addMonths(date, -months),
		PageDown: () => addMonths(date, months),
	};
	const move = moves[event.key];
	if (!move) return;
	event.preventDefault();
	moveTo(move());
	await nextTick();
	focusDay();
}

function onEscape(event: Event) {
	if (!open.value) return;
	event.stopPropagation();
	close(true);
}

function onFocusOut(event: FocusEvent) {
	const next = event.relatedTarget as Node | null;
	if (next && !rootEl.value?.contains(next)) close();
}

function onDocumentPointer(event: PointerEvent) {
	if (!rootEl.value?.contains(event.target as Node)) close();
}

onMounted(() => {
	emitPhase('init', 'datepicker', rootEl.value);
	emitPhase('initialed', 'datepicker', rootEl.value);
	emitPhase('load', 'datepicker', rootEl.value);
	emitPhase('loaded', 'datepicker', rootEl.value);
	emitPhase('render', 'datepicker', rootEl.value);
	emitPhase('rendered', 'datepicker', rootEl.value);
});

onBeforeUnmount(() => {
	document.removeEventListener('pointerdown', onDocumentPointer);
	emitPhase('destroy', 'datepicker', rootEl.value);
	emitPhase('destroyed', 'datepicker', rootEl.value);
});

defineExpose({ open: show, close });
</script>
