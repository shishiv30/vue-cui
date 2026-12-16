import type { Meta, StoryObj } from '@storybook/vue3-vite';
import { expect, waitFor } from 'storybook/test';
import Toast from './Toast.vue';
import { showToast, toasts } from './toastModel';

const meta = {
	title: 'Components/Toast',
	component: Toast,
	tags: ['autodocs'],
	parameters: {
		docs: {
			description: {
				component:
					'Info toast. Mount `<Toast />` once (App.vue); call `showToast(text, ms = 5000)` anywhere. It flies in from the top, stays 5 s, then fades out. Click copies the text ("Copied"). Same text again replaces the old toast. Reduced motion: no fly-in.',
			},
		},
	},
	args: { text: 'Location is blocked for this site. Allow it in the browser and try again' },
	argTypes: {
		text: {
			control: 'text',
			description: 'Info text passed to `showToast`.',
			table: { category: 'showToast', type: { summary: 'string' } },
		},
	},
	render: (args) => ({
		components: { Toast },
		setup: () => ({ show: () => showToast(args.text) }),
		template:
			'<div><button class="btn" type="button" @click="show">Show toast</button><Toast /></div>',
	}),
} satisfies Meta<{ text: string }>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
	play: async ({ canvasElement, args }) => {
		toasts.value = [];
		showToast(args.text);
		await waitFor(() =>
			expect(canvasElement.querySelector('.toast')?.textContent).toContain(args.text),
		);
	},
};
