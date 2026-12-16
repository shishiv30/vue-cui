import type { Meta, StoryObj } from '@storybook/vue3-vite';
import { ref } from 'vue';
import Ranger from './Ranger.vue';

const meta = {
	title: 'Components/Ranger',
	component: Ranger,
	tags: ['autodocs'],
	parameters: {
		docs: {
			description: {
				component:
					"Range pick as a group button: `Any 1 2 3 4 5+`. The first click on N picks N to the end. Each next click picks the range between the previous click and the new one. Same number twice picks only N. `Any` resets. `v-model` is `[min, max]` (`''` is unbounded).",
			},
		},
	},
	args: { max: 5 },
	argTypes: {
		max: { control: 'number', description: 'Last button (shown as `max+`).' },
	},
	render: (args) => ({
		components: { Ranger },
		setup: () => ({ args, pair: ref<[string, string]>(['', '']) }),
		template: '<div><Ranger v-bind="args" v-model="pair" /><p>{{ pair }}</p></div>',
	}),
} satisfies Meta<typeof Ranger>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
