import type { Meta, StoryObj } from '@storybook/vue3-vite';
import { expect } from 'storybook/test';
import Donut from './Donut.vue';
import { donutMock, type DonutUiModel } from './donutModel';

const meta = {
	title: 'Components/Donut',
	component: Donut,
	tags: ['autodocs'],
	parameters: {
		docs: {
			description: {
				component:
					'Decision: new component. `Circle` is a CSS class (a bordered badge) and cannot draw a share ring. Pure SVG ring with a legend. Center text defaults to the total. Colors come from palette classes.',
			},
		},
	},
	argTypes: {
		segments: { control: 'object', description: 'Slices: label, value, optional theme.' },
		centerText: { control: 'text', description: 'Big text in the hole. Default: the total.' },
		centerLabel: { control: 'text', description: 'Small text under it.' },
		thickness: { control: 'number', description: 'Ring thickness, box is 100. Default 14.' },
		title: { control: 'text', description: 'Accessible name.' },
	},
	args: { ...donutMock },
} satisfies Meta<DonutUiModel>;

export default meta;
type Story = StoryObj<DonutUiModel>;

const render: Story['render'] = (args) => ({
	components: { Donut },
	setup() {
		return { args };
	},
	template: '<Donut :model="args" />',
});

export const Default: Story = {
	render,
	play: async ({ canvas }) => {
		await expect(canvas.getByText('1k')).toBeVisible();
	},
};

export const CustomCenter: Story = { args: { centerText: '54%', centerLabel: 'Organic' }, render };

export const Single: Story = {
	args: { segments: [{ label: 'All', value: 10, theme: 'safe' }], centerText: '100%' },
	render,
};
