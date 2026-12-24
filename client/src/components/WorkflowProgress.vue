<template>
	<component
		:is="model.readonly ? 'div' : 'nav'"
		v-if="view.items.length"
		ref="rootEl"
		class="workflow-progress"
		:class="[model.className, { measured: view.measured }]"
		:aria-label="model.readonly ? undefined : 'Progress'"
	>
		<p class="workflow-progress-count">
			Step {{ view.current }}<template v-if="view.total"> of {{ view.total }}</template>
		</p>
		<progress
			v-if="view.bar !== undefined"
			class="workflow-progress-bar"
			max="100"
			:value="view.bar"
			aria-label="Progress"
		></progress>
		<ol class="workflow-progress-list">
			<li
				v-for="item in view.items"
				:key="item.id"
				class="workflow-progress-step"
				:class="[item.state, { current: item.current, disabled: item.locked }]"
				:aria-current="item.current && item.state !== 'done' ? 'step' : undefined"
			>
				<component
					:is="item.clickable ? 'button' : 'span'"
					class="workflow-progress-item"
					:type="item.clickable ? 'button' : undefined"
					@click="item.clickable && go(item.id)"
				>
					<span class="workflow-progress-marker" aria-hidden="true">
						<i v-if="item.state === 'done'" class="icon-check"></i>
						<i v-else-if="item.state === 'error'" class="icon-exclamation-circle"></i>
						<template v-else>{{ item.number }}</template>
					</span>
					<span class="workflow-progress-title">{{ item.title }}</span>
					<span v-if="item.optional" class="workflow-progress-note">Optional</span>
					<span v-if="item.text" class="workflow-progress-text">{{ item.text }}</span>
					<span v-if="item.state === 'done'" class="workflow-progress-sr">Done</span>
					<span v-else-if="item.state === 'error'" class="workflow-progress-sr">Failed</span>
				</component>
			</li>
		</ol>
	</component>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { emit as emitBus } from '../utils/event';
import { emitPhase } from './emitPhase';
import { normalizeWorkflowProgress, type WorkflowProgressUiModel } from './workflowProgressModel';

const props = defineProps<{
	model: WorkflowProgressUiModel;
}>();

const emit = defineEmits<{
	/** Fires with the id of the done step the user chose. The component does not move itself. */
	change: [id: string];
}>();

const rootEl = ref<HTMLElement | null>(null);

const view = computed(() => normalizeWorkflowProgress(props.model));
const currentId = computed(() => view.value.items[view.value.current - 1]?.id);

function go(id: string) {
	emitBus('change.workflowprogress', [rootEl.value, id]);
	emit('change', id);
}

watch(currentId, (id) => emitBus('changed.workflowprogress', [rootEl.value, id]), {
	flush: 'post',
});

onMounted(() => {
	emitPhase('init', 'workflowprogress', rootEl.value);
	emitPhase('initialed', 'workflowprogress', rootEl.value);
	emitPhase('load', 'workflowprogress', rootEl.value);
	emitPhase('loaded', 'workflowprogress', rootEl.value);
	emitPhase('render', 'workflowprogress', rootEl.value);
	emitPhase('rendered', 'workflowprogress', rootEl.value);
});

onBeforeUnmount(() => {
	emitPhase('destroy', 'workflowprogress', rootEl.value);
	emitPhase('destroyed', 'workflowprogress', rootEl.value);
});
</script>
