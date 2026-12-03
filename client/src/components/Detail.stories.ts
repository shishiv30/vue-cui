import type { Meta, StoryObj } from '@storybook/vue3-vite';
import { expect } from 'storybook/test';
import Detail from './Detail.vue';
import type { PropertyDetailModel } from './detailModel';

const model: PropertyDetailModel = {
	title: '1200 Sample St',
	subtitle: 'Austin, TX 78745',
	tags: { items: [{ text: 'Active' }, { text: '3 bd' }, { text: '2 ba' }] },
	paragraph: { text: 'Bright single-story home with a large yard and an updated kitchen.' },
	record: {
		heading: 'Facts',
		items: [
			{ key: 'Year built', value: 1978 },
			{ key: 'Lot', value: '7,405 sqft' },
		],
	},
};

const meta = {
	title: 'Components/Detail',
	component: Detail,
	tags: ['autodocs'],
	parameters: {
		docs: {
			description: {
				component:
					'Listing body: title, tags, photos, description, facts, open houses and history. `placeholder` shows the skeleton. The optional default slot renders page content after the body (hidden while `placeholder`).',
			},
		},
	},
	args: { model, placeholder: false },
} satisfies Meta<typeof Detail>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

/** Page sections after the body go in the default slot. */
export const WithSlot: Story = {
	render: (args) => ({
		components: { Detail },
		setup: () => ({ args }),
		template: `
<Detail v-bind="args">
	<section class="section">
		<h2 class="f4 text-bold">Nearby places</h2>
		<p>Page content rendered after the listing body.</p>
	</section>
</Detail>`,
	}),
	play: async ({ canvas }) => {
		await expect(canvas.getByRole('heading', { name: 'Nearby places' })).toBeInTheDocument();
	},
};
