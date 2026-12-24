<template>
	<div class="page-workflow">
		<PageHeader :model="header" />
		<main v-if="flow" class="fixed fixed-max-xs grid grid-xs-1">
			<template v-if="ready">
				<WorkflowProgress v-if="!blocked" :model="progress" @change="wf!.goTo($event)" />
				<div v-if="message || saveFailed" class="workflow-note" role="status">
					<p v-if="message">{{ message }}</p>
					<p v-if="saveFailed">We couldn't save. Try again.</p>
					<button v-if="canRestart" type="button" class="btn default small" @click="wf!.reset()">
						Start over
					</button>
				</div>
				<form v-if="!blocked" class="form" novalidate :aria-busy="busy" @submit.prevent="submit">
					<div class="workflow-stage" :class="direction">
						<Transition name="workflow-step" @before-leave="setInert">
							<section :key="`${state.step}:${loads}`" class="workflow-step">
								<div class="workflow-step-inner">
									<div class="workflow-step-body grid grid-xs-1">
										<h1 ref="heading" class="f3 text-bold" tabindex="-1">{{ step.title }}</h1>
										<p v-if="step.data?.help">{{ step.data.help }}</p>
										<component
											:is="flow.comps[step.comp as keyof typeof flow.comps]"
											ref="stepRef"
											:model="stepModel"
											@change="error = ''"
											@next="wf!.next($event)"
											@back="wf!.back()"
										/>
									</div>
								</div>
							</section>
						</Transition>
					</div>
					<p v-if="errorText" class="workflow-error" role="alert">{{ errorText }}</p>
					<div v-if="!state.done" class="workflow-actions">
						<button v-if="backAllowed" type="button" class="btn default" @click="back">Back</button>
						<button v-if="step.optional" type="button" class="btn default" @click="wf!.skip()">
							Skip
						</button>
						<button
							type="submit"
							class="btn primary"
							:class="{ loading: busy }"
							@click="ignoreRepeat"
						>
							{{ actionText }}
						</button>
					</div>
				</form>
			</template>
			<div v-else aria-busy="true">
				<p>Loading…</p>
				<div class="workflow-loading skeleton"></div>
			</div>
		</main>
		<PageFooter v-if="footer" :model="footer" />
	</div>
</template>

<script setup lang="ts">
import { computed, nextTick, onMounted, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { canBack, progressOf } from '../../../helpers/workflow';
import { usePropertyStore } from '../store';
import { emit } from '../utils/event';
import PageHeader from '../components/PageHeader.vue';
import { headerMock } from '../components/headerModel';
import WorkflowProgress from '../components/WorkflowProgress.vue';
import PageFooter from './PageFooter.vue';
import { useWorkflow, type WorkflowNote } from './useWorkflow';
import valuationDemo from './workflows/valuation-demo';
import miniDemo from './workflows/mini-demo';
import type { StepExpose } from './workflows/stepModel';

/** Host of a JSON workflow: shows the step, owns the actions, sends the bus events. */
const NOTES: Record<WorkflowNote, string> = {
	'': '',
	resumed: 'Welcome back. Continue or start over.',
	expired: 'This session expired. Start again.',
	updated: 'Updated from another tab.',
	changed: 'This form has changed. Start again.',
};

const store = usePropertyStore();
const route = useRoute();
const router = useRouter();
const header = headerMock;
const footer = computed(() => store.footer);

const id = String(route.params.id);
const flows = { 'valuation-demo': valuationDemo, 'mini-demo': miniDemo };
const flow = flows[id as keyof typeof flows];
const queryStep = () => (typeof route.query.step === 'string' ? route.query.step : undefined);
/** A `router.back()` of ours that has not arrived yet. */
let popping = false;

const url = {
	push: (step: string) => void router.push({ query: { ...route.query, step } }),
	replace: (step: string) => void router.replace({ query: { ...route.query, step } }),
	back(step: string) {
		const previous = router.options.history.state.back;
		const target = typeof previous === 'string' ? router.resolve(previous) : null;
		if (target?.path === route.path && target.query.step === step) {
			popping = true;
			router.back();
		} else {
			url.replace(step);
		}
	},
};

const kept = store.workflow?.id === id ? store.workflow.saved : undefined;
const wf =
	flow &&
	useWorkflow(flow.definition, flow, {
		saved: kept,
		urlStep: queryStep(),
		url,
		confirm: (text) => window.confirm(text),
	});

// Refs of `wf`, at top level so that the template unwraps them.
const state = wf?.state ?? ref();
const busy = wf?.busy ?? ref(false);
const error = wf?.error ?? ref('');
const saveFailed = wf?.saveFailed ?? ref(false);
const ready = wf?.ready ?? ref(false);
const blocked = wf?.blocked ?? ref(false);
const loads = wf?.loads ?? ref(0);

const step = computed(() => flow.definition.steps[state.value.step]);
const index = computed(() => state.value.path.indexOf(state.value.step));
const backAllowed = computed(() => canBack(flow.definition, state.value));
const progress = computed(() => {
	const { steps, total } = progressOf(flow.definition, state.value);
	return { steps, total, readonly: state.value.done };
});
const stepModel = computed(() => ({
	data: step.value.data ?? {},
	value: state.value.answers[state.value.step],
	answers: state.value.answers,
	busy: busy.value,
	error: error.value,
}));
const sent = computed(() => state.value.lock > 0 && index.value === state.value.lock);
const message = computed(() => {
	if (wf?.note.value) return NOTES[wf.note.value];
	if (sent.value) return 'Thanks. We got your request.';
	return state.value.done ? 'Done.' : '';
});
const canRestart = computed(
	() => wf?.note.value === 'resumed' || blocked.value || !!state.value.done,
);
const errorText = computed(() => {
	if (error.value === 'maybe') return "We don't know if it was sent. You can send it again.";
	return error.value ? 'Not available now. Try again soon.' : '';
});
const actionText = computed(() => {
	if (wf?.maybe.value === state.value.step) return 'Send again';
	if (step.value.submit && index.value >= state.value.lock) return 'Send';
	return step.value.next ? 'Next' : 'Finish';
});

const heading = ref<HTMLElement | null>(null);
const stepRef = ref<StepExpose | null>(null);
const direction = ref<'forward' | 'back'>('forward');

async function submit(event: Event) {
	if (busy.value || state.value.done) return;
	const form = event.target as HTMLFormElement;
	if (stepRef.value?.submit() === false) {
		await nextTick();
		form.querySelector<HTMLElement>('[aria-invalid="true"], [data-invalid] input')?.focus();
	}
}

/** The second click of a double click must not move from the next step (AC5). */
function ignoreRepeat(event: MouseEvent) {
	if (event.detail > 1) event.preventDefault();
}

function back() {
	if (!popping) wf!.back();
}

/** The leaving step stays for the animation: it must not take focus or input. */
function setInert(element: Element) {
	element.setAttribute('inert', '');
}

/** Ids only, never answers (platform/tracking.md). */
function track(name: 'start' | 'step' | 'back' | 'done') {
	const { version, step: current } = state.value;
	emit('track', {
		component: 'workflow',
		event: `workflow_${name}`,
		data: { id, version, step: current },
	});
}

if (wf) {
	watch(
		() => ({
			step: state.value.step,
			path: state.value.path,
			done: state.value.done,
			runId: state.value.runId,
			loads: loads.value,
		}),
		(now, before) => {
			const from = before.path.indexOf(before.step);
			const to = before.path.indexOf(now.step);
			// Only a new step turns the animation: a save must not change it half way.
			if (now.step !== before.step) direction.value = to !== -1 && to < from ? 'back' : 'forward';
			// A state loaded from the server is not a move of the user.
			if (now.loads !== before.loads) return;
			if (now.runId !== before.runId) track('start');
			else if (now.step !== before.step) track(direction.value === 'back' ? 'back' : 'step');
			else if (now.done && !before.done) track('done');
		},
	);

	watch(
		() => state.value.step,
		async () => {
			await nextTick();
			const element = heading.value;
			if (!element) return;
			element.focus({ preventScroll: true });
			if (element.getBoundingClientRect().top < 0) element.scrollIntoView();
		},
		{ flush: 'post' },
	);

	// Kept for a return to this page inside the app.
	watch(state, (saved) => {
		store.workflow = { id, saved };
	});

	watch(
		() => route.query.step,
		() => {
			if (route.name !== 'workflow' || route.params.id !== id) return;
			popping = false;
			wf.showStep(queryStep());
		},
	);

	onMounted(async () => {
		document.title = store.title;
		await wf.mount(queryStep());
		if (!kept && wf.note.value !== 'resumed') track('start');
	});
}
</script>
