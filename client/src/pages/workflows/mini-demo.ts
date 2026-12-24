import definition from '../../../../data/workflows/mini-demo.json';
import type { WorkflowDefinition } from '../../../../helpers/workflow';
import ChoiceStep from './ChoiceStep.vue';
import FieldsStep from './FieldsStep.vue';
import SummaryStep from './SummaryStep.vue';

export default {
	definition: definition as unknown as WorkflowDefinition,
	comps: { FieldsStep, ChoiceStep, SummaryStep },
	rules: {},
	submits: {},
};
