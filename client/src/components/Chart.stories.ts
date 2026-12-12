import type { Meta, StoryObj } from '@storybook/vue3-vite';
import { expect } from 'storybook/test';
import Chart from './Chart.vue';
import { chartMock, type ChartUiModel } from './chartModel';

const meta = {
	title: 'Components/Chart',
	component: Chart,
	tags: ['autodocs'],
	parameters: {
		docs: {
			description: {
				component:
					'Decision: new component. `Circle` is a CSS class, not a Vue component, and no chart existed. Pure SVG line or bar chart, scaled by viewBox. Colors come from palette classes (`major`, `minor`, `safe`, `danger`, `tip`). Hover a point or bar to see its value.',
			},
		},
	},
	argTypes: {
		type: { control: 'inline-radio', options: ['line', 'bar'], description: '`line` or `bar`.' },
		labels: { control: 'object', description: 'X axis labels.' },
		series: { control: 'object', description: 'Series: name, values, optional theme.' },
		max: { control: 'number', description: 'Y axis top. Default: data max, rounded up.' },
		height: { control: 'number', description: 'SVG height in viewBox units. Default 240.' },
		title: { control: 'text', description: 'Accessible name.' },
	},
	args: { ...chartMock },
} satisfies Meta<ChartUiModel>;

export default meta;
type Story = StoryObj<ChartUiModel>;

const render: Story['render'] = (args) => ({
	components: { Chart },
	setup() {
		return { args };
	},
	template: '<Chart :model="args" />',
});

export const Line: Story = {
	render,
	play: async ({ canvas }) => {
		await expect(canvas.getByText('Visits')).toBeVisible();
	},
};

export const Bar: Story = { args: { type: 'bar' }, render };

export const FixedMax: Story = { args: { max: 1000 }, render };
