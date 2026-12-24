import type { Meta, StoryObj } from '@storybook/vue3-vite';
import { expect } from 'storybook/test';
import { computed } from 'vue';
import Radio from './Radio.vue';
import { radioMock, type FormEnumOption } from './formEnumOption';

type RadioStoryArgs = {
	model: string;
	data: FormEnumOption[];
	label: string;
	groupClass: string;
};

const meta = {
	title: 'Components/Radio',
	component: Radio,
	tags: ['autodocs'],
	parameters: {
		docs: {
			description: {
				component:
					'Single-choice radios. Controls are the v-model string, the option list, and an optional group label.',
			},
		},
	},
	argTypes: {
		model: {
			control: 'text',
			description: 'Selected option value. Empty string is unselected.',
			table: { category: 'props', type: { summary: 'string' } },
		},
		data: {
			control: 'object',
			description: 'Options. value is submitted; text is the label.',
			table: { category: 'props', type: { summary: 'FormEnumOption[]' } },
		},
		label: {
			control: 'text',
			description: 'Optional group heading.',
			table: { category: 'props', type: { summary: 'string' } },
		},
		groupClass: {
			control: 'text',
			description: 'Extra classes on the option group, such as `group-btn default`.',
			table: { category: 'props', type: { summary: 'string' } },
		},
	},
} satisfies Meta<RadioStoryArgs>;

export default meta;
type Story = StoryObj<RadioStoryArgs>;

export const Default: Story = {
	args: {
		model: 'Male',
		data: radioMock,
		label: 'Select Gender',
		groupClass: '',
	},
	render: (args) => ({
		components: { Radio },
		setup() {
			const model = computed({
				get: () => args.model,
				set: (value: string) => {
					args.model = value;
				},
			});
			const data = computed(() => args.data);
			const label = computed(() => args.label);
			const groupClass = computed(() => args.groupClass);
			return { model, data, label, groupClass };
		},
		template: '<Radio v-model="model" :data="data" :label="label" :group-class="groupClass" />',
	}),
	play: async ({ canvas, userEvent }) => {
		await userEvent.click(canvas.getByText('Female'));
		const female = canvas.getAllByRole('radio', { hidden: true })[1];
		await expect(female).toBeChecked();
	},
};

export const GroupButton: Story = {
	args: {
		model: 'Male',
		data: radioMock,
		label: 'Select Gender',
		groupClass: 'group-btn default',
	},
	render: Default.render,
	play: Default.play,
};

export const Keyboard: Story = {
	args: Default.args,
	render: Default.render,
	play: async ({ canvas, userEvent }) => {
		const [male, female] = canvas.getAllByRole('radio');
		await userEvent.tab();
		await expect(male).toHaveFocus();
		await userEvent.keyboard('{ArrowDown}');
		await expect(female).toHaveFocus();
		await expect(female).toBeChecked();
	},
};
