import type { Meta, StoryObj } from '@storybook/vue3-vite';
import { expect, fn } from 'storybook/test';
import { computed, ref, watch } from 'vue';
import WorkflowProgress from './WorkflowProgress.vue';
import { workflowProgressMock, type WorkflowProgressUiModel } from './workflowProgressModel';

type WorkflowProgressStoryArgs = WorkflowProgressUiModel & {
	change?: (id: string) => void;
};

const meta = {
	title: 'Components/WorkflowProgress',
	component: WorkflowProgress,
	tags: ['autodocs'],
	parameters: {
		docs: {
			description: {
				component:
					'Step list for a multi-step flow. A new component: no existing one draws ordered steps (Shifter is a card scroller, Pagination counts pages). Done steps are buttons that emit `change` with the step id; the caller moves. Narrow screens show the current step and a thin bar.',
			},
		},
	},
	argTypes: {
		steps: {
			control: 'object',
			description: '`{ id, title, text?, state?, optional?, locked? }` in order.',
		},
		readonly: { control: 'boolean', description: 'Text only, no tab stop.' },
		total: { control: 'number', description: 'Step count, only when certain.' },
		percent: { control: 'number', description: '0 to 100, only when really known.' },
		className: { control: 'text', description: 'Extra class on the root.' },
		change: { table: { category: 'events' } },
	},
	render: (args) => ({
		components: { WorkflowProgress },
		setup() {
			const chosen = ref('');
			watch(
				() => args.steps,
				() => (chosen.value = ''),
			);
			const model = computed<WorkflowProgressUiModel>(() => {
				const index = args.steps.findIndex((step) => step.id === chosen.value);
				return {
					steps:
						index < 0
							? args.steps
							: args.steps.map((step, i) => ({
									...step,
									state: i < index ? 'done' : i === index ? 'active' : undefined,
								})),
					readonly: args.readonly,
					total: args.total,
					percent: args.percent,
					className: args.className,
				};
			});
			function onChange(id: string) {
				chosen.value = id;
				args.change?.(id);
			}
			return { model, onChange };
		},
		template: '<WorkflowProgress :model="model" @change="onChange" />',
	}),
} satisfies Meta<WorkflowProgressStoryArgs>;

export default meta;
type Story = StoryObj<WorkflowProgressStoryArgs>;

export const Interactive: Story = {
	args: { ...workflowProgressMock, change: fn() },
	play: async ({ canvas, args, userEvent }) => {
		await userEvent.click(canvas.getByRole('button', { name: /Address/ }));
		await expect(args.change).toHaveBeenCalledWith('address');
		await expect(canvas.getByText('Step 1 of 4')).toBeInTheDocument();
	},
};

export const ReadOnly: Story = {
	args: { ...workflowProgressMock, readonly: true },
	play: async ({ canvas }) => {
		await expect(canvas.queryByRole('navigation')).toBeNull();
		await expect(canvas.queryByRole('button')).toBeNull();
	},
};

export const UnknownTotal: Story = {
	args: {
		steps: [
			{ id: 'address', title: 'Address', state: 'done' },
			{ id: 'type', title: 'Home type', state: 'active' },
		],
	},
	play: async ({ canvas }) => {
		await expect(canvas.getByText('Step 2')).toBeInTheDocument();
		await expect(canvas.queryByRole('progressbar')).toBeNull();
	},
};

export const Locked: Story = {
	args: {
		steps: [
			{ id: 'contact', title: 'Contact', state: 'done', locked: true },
			{ id: 'address', title: 'Address', state: 'done' },
			{ id: 'review', title: 'Review', state: 'active' },
		],
		total: 3,
	},
	play: async ({ canvas }) => {
		await expect(canvas.queryByRole('button', { name: /Contact/ })).toBeNull();
		await expect(canvas.getByRole('button', { name: /Address/ })).toBeInTheDocument();
	},
};

export const Failed: Story = {
	args: {
		steps: [
			{ id: 'address', title: 'Address', state: 'done' },
			{ id: 'send', title: 'Send', state: 'error' },
		],
		total: 2,
	},
};

export const Percent: Story = {
	args: { ...workflowProgressMock, percent: 40 },
};

export const LongTitles: Story = {
	args: {
		steps: [
			{ id: 'a', title: 'Where the property you want to sell is located', state: 'done' },
			{
				id: 'b',
				title: 'Renovations, additions and everything else that changed the home',
				text: 'Include work done by earlier owners when you know about it',
				state: 'active',
				optional: true,
			},
			{ id: 'c', title: 'Supercalifragilisticexpialidociousstepnamewithoutspaces' },
		],
		total: 3,
	},
};
