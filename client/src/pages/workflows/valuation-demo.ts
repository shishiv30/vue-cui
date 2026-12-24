import definition from '../../../../data/workflows/valuation-demo.json';
import type { Rule, WorkflowDefinition } from '../../../../helpers/workflow';
import ChoiceStep from './ChoiceStep.vue';
import FieldsStep from './FieldsStep.vue';
import SummaryStep from './SummaryStep.vue';
import { createMockSubmit } from './mockSubmit';

const homeType: Rule = (answers) => String(answers.type);

export default {
	definition: definition as unknown as WorkflowDefinition,
	comps: { FieldsStep, ChoiceStep, SummaryStep },
	rules: { homeType },
	submits: { sendDemoLead: createMockSubmit() },
};
