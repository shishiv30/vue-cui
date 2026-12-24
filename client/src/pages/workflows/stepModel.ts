/** The step contract (docs/integration/workflow/ui.md). A step does not know its workflow. */
import type { Answers } from '../../../../helpers/workflow';

export interface StepModel {
	/** The step's `data` from the definition. */
	data: Record<string, unknown>;
	/** The saved answer of this step. */
	value: unknown;
	answers: Readonly<Answers>;
	busy: boolean;
	error: string;
}

export type StepEmits = {
	change: [value: unknown];
	next: [value: unknown];
	back: [];
};

/** The host's Next calls this. `false`: a field is invalid and nothing was emitted. */
export interface StepExpose {
	submit: () => boolean;
}
