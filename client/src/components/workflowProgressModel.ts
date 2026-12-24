/** A step's progress. Missing means the step is still coming. */
export type WorkflowProgressState = 'done' | 'active' | 'error';

/** One step of the list. */
export interface WorkflowProgressStep {
	/** Sent with the `change` event. */
	id: string;
	/** Short name of the step. */
	title: string;
	/** One line of extra detail under the title (wide screens only). */
	text?: string;
	/** `done`, `active` (now) or `error` (failed). Missing means coming. */
	state?: WorkflowProgressState;
	/** Shows "Optional" next to the title. */
	optional?: boolean;
	/** A done step before the lock: shown as done, but not clickable. */
	locked?: boolean;
}

/**
 * A list of steps to draw. It knows nothing about workflows.
 * A step skipped by a branch is left out of the list.
 */
export interface WorkflowProgressUiModel {
	/** Steps in order. */
	steps: WorkflowProgressStep[];
	/** Text only: no landmark, no buttons, no tab stop. */
	readonly?: boolean;
	/**
	 * How many steps there are, only when that is certain. With it the count reads
	 * "Step 2 of 4", without it "Step 2".
	 */
	total?: number;
	/** 0 to 100, only when the caller really knows it. */
	percent?: number;
	/** Extra class on the root. */
	className?: string;
}

export const workflowProgressMock: WorkflowProgressUiModel = {
	steps: [
		{ id: 'address', title: 'Address', state: 'done' },
		{ id: 'home', title: 'Home details', text: 'Beds, baths and size', state: 'active' },
		{ id: 'photos', title: 'Photos', optional: true },
		{ id: 'contact', title: 'Contact' },
	],
	total: 4,
};

/** One step, ready to draw. */
export interface WorkflowProgressItemView extends WorkflowProgressStep {
	/** 1-based position in the list. */
	number: number;
	/** The step the user is on. The only one a narrow screen shows. */
	current: boolean;
	/** Done, not locked, and the list is interactive. */
	clickable: boolean;
}

export interface WorkflowProgressView {
	items: WorkflowProgressItemView[];
	/** 1-based number of the current step, 0 for an empty list. */
	current: number;
	total?: number;
	/** Width of the bar, 0 to 100. Missing means no bar. */
	bar?: number;
	/** The caller gave `percent`, so the bar shows at every width. */
	measured: boolean;
}

/** Works out the current step, the count and the bar. */
export function normalizeWorkflowProgress(model: WorkflowProgressUiModel): WorkflowProgressView {
	const steps = model.steps ?? [];
	// Now is the active step, else the failed one, else (all done) the last done one.
	let index = steps.findIndex((step) => step.state === 'active');
	if (index < 0) index = steps.findIndex((step) => step.state === 'error');
	if (index < 0) index = steps.map((step) => step.state).lastIndexOf('done');
	if (index < 0) index = 0;
	const current = steps.length ? index + 1 : 0;
	const total =
		Number.isInteger(model.total) && model.total! >= current && current > 0
			? model.total
			: undefined;
	const measured = Number.isFinite(model.percent);
	let bar: number | undefined;
	if (measured) bar = Math.min(100, Math.max(0, model.percent!));
	else if (total) bar = Math.round((current / total) * 100);
	const items = steps.map((step, i) => ({
		...step,
		number: i + 1,
		current: i === index,
		clickable: !model.readonly && step.state === 'done' && !step.locked,
	}));
	return { items, current, total, bar, measured };
}
